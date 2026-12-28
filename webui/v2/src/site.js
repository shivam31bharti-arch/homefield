// The online preview (npm run build:site) is this same app with no studio behind it. SITE is true only there.
export const SITE = import.meta.env.VITE_SITE === "1";
export const ASK = "homefield:get";                    // sent when a button needs a real studio: opens "Get Homefield"
export const PREVIEW = "This is a preview.";           // the error of such a button; the window explains it, so no notice is shown
export const REPO = "https://github.com/toolod-glitch/homefield";
export const OUTSKILL = "https://www.youtube.com/@outskillai";   // who makes Homefield
// two websites that lend a graphics card for free (kaggle.com/settings: sign in or register, then the page with the token)
export const KAGGLE = "https://www.kaggle.com/settings";
export const COLAB = "https://colab.research.google.com/github/toolod-glitch/homefield/blob/main/notebooks/homefield-colab.ipynb";
