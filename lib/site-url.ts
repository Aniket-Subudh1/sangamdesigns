/** The site's public address, for share links and Google. Set SITE_URL after moving to a custom domain. */
export const SITE_URL = (process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://sangamdesigns.vercel.app")).replace(/\/+$/, "");
