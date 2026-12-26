/** Pictures the graphics card may have under way at a time: the one it works on, and the next, so that it never waits for the page. */
const AT_ONCE = 2;

/**
 * The pictures the graphics card was given and has not finished.
 *
 * To the page a picture is done the moment it is given: that the card is slower than the page shows nowhere. What it cannot
 * finish stands in line, and what a person does next shows only after all of that. So each picture gets a mark behind it, which
 * the card reaches when the picture is finished.
 */
export function createPicturesUnderway(gl: Pick<WebGL2RenderingContext,
  'fenceSync' | 'getSyncParameter' | 'deleteSync' | 'flush' | 'SYNC_GPU_COMMANDS_COMPLETE' | 'SYNC_STATUS' | 'UNSIGNALED'>) {
  const marks: WebGLSync[] = [];
  return {
    /** A picture was just given. */
    given() {
      const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (mark) marks.push(mark);
      // Without it the mark may stay with the page, and is never reached.
      gl.flush();
    },
    /** One more would only stand in line. A card that was taken away answers nothing: its pictures are not waited for. */
    enough(): boolean {
      while (marks.length && gl.getSyncParameter(marks[0]!, gl.SYNC_STATUS) !== gl.UNSIGNALED) gl.deleteSync(marks.shift()!);
      return marks.length >= AT_ONCE;
    },
  };
}
export type PicturesUnderway = ReturnType<typeof createPicturesUnderway>;
