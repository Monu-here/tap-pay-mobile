import type { ImageSourcePropType } from 'react-native';

export type OnboardingFeature = {
  icon: 'qrcode' | 'location' | 'shield' | 'card' | 'bolt' | 'lock';
  title: string;
  subtitle: string;
};

export type OnboardingScreenContent = {
  id: string;
  step: number;
  badge: string;
  title: string;
  highlightWord: string;
  description: string;
  imageSource: ImageSourcePropType;
  features: OnboardingFeature[];
};

export const onboardingScreens: OnboardingScreenContent[] = [
  {
    id: 'scan-pay',
    step: 1,
    badge: 'CASHLESS COMMUTE',
    title: 'Scan & Pay on Any Bus in Seconds',
    highlightWord: 'Scan & Pay',
    description:
      'Pay bus fares directly from your phone without carrying exact change. Scan the driver QR code or present your transit pass.',
    imageSource: require('@/assets/images/onboarding-1.jpg'),
    features: [
      {
        icon: 'qrcode',
        title: 'Instant QR Fares',
        subtitle: 'Auto-calculated fares based on your travel stop',
      },
      {
        icon: 'bolt',
        title: 'Offline Tap & Go',
        subtitle: 'Ride without delay even with low cellular signal',
      },
    ],
  },
  {
    id: 'track-routes',
    step: 2,
    badge: 'SMART TRANSIT',
    title: 'Live Bus Tracking & Transit Routes',
    highlightWord: 'Live Bus Tracking',
    description:
      'Track active buses across routes, check nearby stops, and plan your trip before stepping out.',
    imageSource: require('@/assets/images/onboarding-2.jpg'),
    features: [
      {
        icon: 'location',
        title: 'Real-time ETAs',
        subtitle: 'Accurate bus arrival times at your nearest stop',
      },
      {
        icon: 'card',
        title: 'Complete Journey Log',
        subtitle: 'Review past routes, driver ratings, and receipts',
      },
    ],
  },
  {
    id: 'secure-wallet',
    step: 3,
    badge: 'BANK-GRADE TRUST',
    title: 'Secure Transit Pass & Digital Wallet',
    highlightWord: 'Secure Transit Pass',
    description:
      'Protected with a 4-digit MPIN. Top up anytime with eSewa and keep every fare receipt organized.',
    imageSource: require('@/assets/images/onboarding-3.jpg'),
    features: [
      {
        icon: 'shield',
        title: 'MPIN Protection',
        subtitle: 'Authorize every fare payment with your 4-digit PIN',
      },
      {
        icon: 'lock',
        title: 'Instant eSewa Top-up',
        subtitle: 'Load your transit wallet in seconds whenever you need',
      },
    ],
  },
];
