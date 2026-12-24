/** A text in small letters without accents: "Dąb Świerk" is "dab swierk", as someone types it to find it or a file is named. */
export const plainLetters = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss').replace(/[łŁ]/g, 'l').replace(/ı/g, 'i').toLowerCase();
