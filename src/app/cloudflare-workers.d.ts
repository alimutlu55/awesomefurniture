/** What the app uses of the module Cloudflare's runtime provides. */
declare module 'cloudflare:workers' {
  export type { WorkflowStep } from './design-images';
  export interface WorkflowEvent<Payload> { readonly payload: Payload }
  export abstract class WorkflowEntrypoint<Environment> {
    protected readonly env: Environment;
  }
}
