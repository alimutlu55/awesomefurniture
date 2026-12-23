/** What the app uses of the module that only Cloudflare's own runtime has. Not a declaration file: the type check skips those. */
declare module 'cloudflare:workers' {
  export abstract class WorkflowEntrypoint<Environment> {
    protected readonly env: Environment;
  }
}
