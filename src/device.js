// iPhone and iPad only allow web notifications for sites added to the Home Screen.
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isInstalled = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;
export const needsHomeScreen = () => isIOS() && !isInstalled();

// Google refuses to sign people in inside these apps' built-in browsers, where shared alerts often get opened.
export const insideAnotherApp = () => /FBAN|FBAV|FB_IAB|Instagram|Snapchat|musical_ly|BytedanceWebview|TikTok|Line\/|MicroMessenger/i.test(navigator.userAgent);
