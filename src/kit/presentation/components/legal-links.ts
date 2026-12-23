/** The legal pages of the marketing site. */
export const PRIVACY_PAGE = '/privacy/';
const TERMS_PAGE = '/terms/';

/** "Terms of Service" and "Privacy Policy", where a person agrees to something: creating an account, buying credits. */
export const legalLinks = () => '<span class="legal-links">'
  + `<a href="${TERMS_PAGE}" target="_blank" rel="noopener">Terms of Service</a>`
  + `<a href="${PRIVACY_PAGE}" target="_blank" rel="noopener">Privacy Policy</a></span>`;
