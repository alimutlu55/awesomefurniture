export interface Point3 { x: number; y: number; z: number }
export type CameraTarget = import('three').Vector3;
export interface CameraPose extends Point3 { az: number; el: number; dist: number; arc?: number }
export interface CameraTransition extends CameraPose { from: CameraPose; start: number; duration: number }
export interface CameraState {
  az: number; el: number; dist: number; tgt: CameraTarget; tgtY: number;
  /** The view's shift on screen, `vs` sideways and `vy` down: what was moved by the page glides to its place, so both settle to nothing. */
  vs: number; vy: number; vz: number; vzT: number; fitDist: number;
  camGoal: CameraTransition | null;
  zoomTarget: number | null; zoomAnchor: import('three').Vector3 | null; zoomFocus: import('three').Vector3 | null;
  reducedCameraMotion: { readonly matches: boolean };
}
