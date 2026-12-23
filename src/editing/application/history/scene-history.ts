/** Mementos for a scene edit: checkpoint before commands or after a completed
 * gesture using its initial snapshot. Persistence revisions never enter history. */
export function createSceneHistory(snapshot:()=>string, restore:(snapshot:string)=>void, limit = 60) {
    if (!Number.isInteger(limit) || limit < 1) {
        throw new Error('History limit must be positive.');
    }
    const past:string[] = [], future:string[] = [];
    /** What each checkpoint since the last undo took away (the steps to redo, the oldest step past the limit), so that one
     * taken back leaves the history as it was. */
    const dropped:{ future:string[], oldest:string | undefined }[] = [];
    return {
        get undoCount() {
            return past.length;
        }, get redoCount() {
            return future.length;
        },
        checkpoint(before = snapshot()) {
            past.push(before);
            dropped.push({ oldest: past.length > limit ? past.shift() : undefined, future: future.splice(0) });
            if (dropped.length > limit) {
                dropped.shift();
            }
        },
        discardCheckpoint() {
            past.pop();
            const was = dropped.pop();
            if (!was) {
                return;
            }
            if (was.oldest !== undefined) {
                past.unshift(was.oldest);
            }
            future.push(...was.future);
        },
        clear() {
            past.length = 0;
            future.length = 0;
            dropped.length = 0;
        },
        undo() {
            if (!past.length) {
                return false;
            }
            dropped.length = 0;
            future.push(snapshot());
            restore(past.pop()!);
            return true;
        },
        redo() {
            if (!future.length) {
                return false;
            }
            dropped.length = 0;
            past.push(snapshot());
            restore(future.pop()!);
            return true;
        },
    };
}
