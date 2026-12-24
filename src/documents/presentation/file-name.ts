/** A text as a file's name is written: small letters without accents and figures, so "Schränke, Entwurf" is "schranke-entwurf". */
export const fileNameOf = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss').replace(/[łŁ]/g, 'l').replace(/ı/g, 'i')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
