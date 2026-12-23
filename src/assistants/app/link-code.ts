/** A design link's code as it was written. Chat apps turn `--` into a dash and `---` into a long one on the way, which
 * base64url never holds, so a link pasted through one still opens. */
export const mendedCode = (code: string) => code.replace(/\u2014/g, '---').replace(/\u2013/g, '--');
