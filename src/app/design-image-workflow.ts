import { WorkflowEntrypoint } from 'cloudflare:workers';
import { makeDesignImage, workflowSteps, type DesignImagesEnvironment, type WorkflowStep } from './design-images';

/** Makes one AI image in the background, apart from any request, so nobody has to wait for it. One runs per image, under
 * the image's own id. */
export class DesignImageWorkflow extends WorkflowEntrypoint<DesignImagesEnvironment> {
  async run({ payload }: { readonly payload: { readonly id: string } }, step: WorkflowStep) {
    await makeDesignImage(this.env, payload.id, workflowSteps(step));
  }
}
