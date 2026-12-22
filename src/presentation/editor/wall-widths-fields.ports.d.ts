/** A wall's three widths (wall-widths-fields.ts), under its Length and under a piece's filler strips. */
export interface WallWidthsFieldsPorts {
readonly document: Pick<Document, 'createElement'>;
readonly getStudio: () => import('../../domain/studio/studio').Studio | undefined;
readonly measureWall: (id: string, widths: import('../../domain/studio/wall-widths').WallWidths | null) => boolean;
/** An edit was made: rebuild what shows it. */
readonly refresh: () => void;
readonly listen: (target: EventTarget, type: string, handler: (e: Event) => void) => void;
/** What its button asks, and whose length the three are, where the wall itself is not what is chosen. */
readonly ask?: string | undefined;
readonly of?: string | undefined;
}
