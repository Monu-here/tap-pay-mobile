/**
 * HTTP implementation of the registration (signup) service.
 *
 * `POST /auth/register` is an unauthenticated multipart form. The
 * account fields are sent as form parts and the identity-document
 * photos are attached as file parts (`{ uri, name, type }`), which is
 * what the backend's image validators require — a JSON body with a
 * base64 string is rejected.
 *
 * The endpoint answers with a `{ success, message, error_code, errors }`
 * envelope. `success: true` (HTTP 202) means the account was created;
 * every other combination is a failure:
 *   - 422 -> validation, with per-field messages under top-level `errors`
 *   - 409 -> a conflicting resource (duplicate phone / document number)
 *   - 429 -> throttled, with `retry_after`
 *   - 202 with `success: false` -> the duplicate-email response, which
 *     deliberately reads like an acceptance so addresses cannot be
 *     enumerated; it is still a failure here because no new account
 *     was created.
 *
 * A real network failure (DNS/offline/timeout) is distinguished from an
 * HTTP error: only the former becomes the generic "could not reach the
 * server" message.
 */

import { common } from '@/constants/strings';

import { API_BASE_URL } from '../../config/api';
import type { DocumentImage, RegistrationData } from '../../types';
import { toRegistrationPayload } from './payload';
import type { RegistrationResult, RegistrationService } from './types';

const REGISTER_PATH = '/auth/register';
const REQUEST_TIMEOUT_MS = 60000;
const DEFAULT_RETRY_AFTER = 60;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Reads Laravel-style `{ errors: { field: [messages] } }` into `{ field: message }`. */
function fieldErrorsOf(root: Record<string, unknown> | null): Record<string, string> | undefined {
  const errors = root ? asRecord(root.errors) : null;
  if (!errors) return undefined;
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(errors)) {
    const message = Array.isArray(value)
      ? value.find((entry): entry is string => typeof entry === 'string')
      : typeof value === 'string'
        ? value
        : undefined;
    if (message) out[key] = message;
  }
  return Object.keys(out).length ? out : undefined;
}

function readRetryAfter(root: Record<string, unknown> | null, response: Response): number {
  const bodyValue = root?.retry_after ?? asRecord(root?.data)?.retry_after;
  if (typeof bodyValue === 'number' && Number.isFinite(bodyValue)) {
    return Math.max(0, Math.round(bodyValue));
  }
  const header = response.headers?.get?.('Retry-After');
  if (header) {
    const seconds = Number(header);
    if (Number.isFinite(seconds)) return Math.max(0, Math.round(seconds));
  }
  return DEFAULT_RETRY_AFTER;
}

/**
 * Appends a picked image to the form as a file part. React Native's
 * `FormData` accepts a `{ uri, name, type }` object for file uploads;
 * the DOM typings do not model it, hence the cast.
 */
function appendPhoto(
  formData: FormData,
  key: string,
  image: DocumentImage | null | undefined,
): void {
  if (!image?.uri) return;
  const part = {
    uri: image.uri,
    name: image.fileName || `${key}.jpg`,
    type: image.mimeType || 'image/jpeg',
  };
  formData.append(key, part as unknown as Blob);
}

/** Builds the multipart body from the mapped payload. */
function toFormData(payload: ReturnType<typeof toRegistrationPayload>): FormData {
  const formData = new FormData();

  formData.append('name', payload.name);
  formData.append('name_en', payload.name_en);
  if (payload.name_np) formData.append('name_np', payload.name_np);
  formData.append('user_type', payload.user_type);
  formData.append('email', payload.email);
  formData.append('phone', payload.phone);
  if (payload.address) formData.append('address', payload.address);
  if (payload.date_of_birth_ad) formData.append('date_of_birth_ad', payload.date_of_birth_ad);
  if (payload.date_of_birth_bs) formData.append('date_of_birth_bs', payload.date_of_birth_bs);
  formData.append('password', payload.password);
  formData.append('password_confirmation', payload.password_confirmation);

  if (payload.college_name !== undefined) formData.append('college_name', payload.college_name);
  if (payload.college_address !== undefined) {
    formData.append('college_address', payload.college_address);
  }
  if (payload.college_id_number !== undefined) {
    formData.append('college_id_number', payload.college_id_number);
  }
  if (payload.college_id_card_expiry_date !== undefined) {
    formData.append('college_id_card_expiry_date', payload.college_id_card_expiry_date);
  }
  appendPhoto(formData, 'college_id_card_photo', payload.college_id_card_photo);

  if (payload.citizenship_number !== undefined) {
    formData.append('citizenship_number', payload.citizenship_number);
  }
  appendPhoto(formData, 'citizenship_front_photo', payload.citizenship_front_photo);
  appendPhoto(formData, 'citizenship_back_photo', payload.citizenship_back_photo);

  if (payload.senior_citizen_card_number !== undefined) {
    formData.append('senior_citizen_card_number', payload.senior_citizen_card_number);
  }
  appendPhoto(formData, 'senior_citizen_card_front_photo', payload.senior_citizen_card_front_photo);
  appendPhoto(formData, 'senior_citizen_card_back_photo', payload.senior_citizen_card_back_photo);

  return formData;
}

async function interpretRegistrationResponse(response: Response): Promise<RegistrationResult> {
  const text = await response.text();
  const root = asRecord(safeParse(text));
  const success = root?.success === true;
  const message = typeof root?.message === 'string' ? root.message : null;

  // 2xx with success:true is the only success shape.
  if (response.ok && success) {
    return { ok: true };
  }

  if (response.status === 429) {
    return {
      ok: false,
      message: message ?? common.rateLimited,
      retryAfter: readRetryAfter(root, response),
    };
  }

  if (response.status === 422) {
    return {
      ok: false,
      message: message ?? 'Please fix the highlighted fields.',
      fieldErrors: fieldErrorsOf(root),
    };
  }

  if (response.status === 409) {
    // Conflicting resource: duplicate phone number or document number.
    return { ok: false, message: message ?? common.generic };
  }

  // 2xx but success:false — the duplicate-email anti-enumeration
  // response. No account was created, so it is a failure here.
  if (response.ok && !success) {
    return { ok: false, message: message ?? common.generic };
  }

  if (response.status >= 500) {
    return { ok: false, message: common.serverError };
  }

  return { ok: false, message: message ?? common.generic };
}

export class PlatformRegistrationService implements RegistrationService {
  async register(data: RegistrationData): Promise<RegistrationResult> {
    const payload = toRegistrationPayload(data);
    const formData = toFormData(payload);

    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      // Show exactly what register sends; passwords are redacted (never logged).
      console.log('[register] request fields', {
        name: payload.name,
        name_en: payload.name_en,
        user_type: payload.user_type,
        email: payload.email,
        phone: payload.phone,
        locale: 'n/a (not sent)',
        password: '***',
        password_confirmation: '***',
        hasCollegePhoto: Boolean(payload.college_id_card_photo?.uri),
        hasCitizenshipFrontPhoto: Boolean(payload.citizenship_front_photo?.uri),
        hasSeniorCardFrontPhoto: Boolean(payload.senior_citizen_card_front_photo?.uri),
      });
    }

    let responseText = '';
    let status = 0;
    let ok = false;
    try {
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${API_BASE_URL}${REGISTER_PATH}`);
        xhr.setRequestHeader('Accept', 'application/json');
        xhr.timeout = REQUEST_TIMEOUT_MS;
        xhr.onload = () => {
          status = xhr.status;
          ok = xhr.status >= 200 && xhr.status < 300;
          responseText = xhr.responseText ?? '';
          resolve();
        };
        xhr.onerror = () => reject(new Error('Network request failed'));
        xhr.onabort = () => reject(new Error('aborted'));
        xhr.ontimeout = () => reject(new Error('timeout'));
        xhr.send(formData);
      });
    } catch (error) {
      if (typeof __DEV__ !== 'undefined' && __DEV__) {
        const reason = error instanceof Error ? `${error.name}: ${error.message}` : 'unknown error';
        console.log(`[register] no response (${reason})`);
      }
      if (error instanceof Error && error.message === 'timeout') {
        return {
          ok: false,
          message: 'Account creation is taking longer than expected. Check your connection and try again; your details are still saved on this screen.',
        };
      }
      return {
        ok: false,
        message: 'Could not reach the Gantbya Pay server. Check your internet connection. For a local build, make sure your phone can reach the API server on the same network.',
      };
    }

    const response = new Response(responseText, { status, statusText: ok ? 'OK' : 'Error' });
    return await interpretRegistrationResponse(response);
  }
}
