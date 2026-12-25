// The online preview (npm run build:site) is this same app with no studio behind it. SITE is true only there.
export const SITE = import.meta.env.VITE_SITE === "1";
export const ASK = "homefield:get";                    // sent when a button needs a real studio: opens "Get Homefield"
export const PREVIEW = "This is a preview.";           // the error of such a button; the window explains it, so no notice is shown
export const REPO = "https://github.com/shivam31bharti-arch/homefield";
