import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from 'cloudflare:workers';
import { makeDesignImage, workflowSteps, type DesignImagesEnvironment } from './design-images';

/** Makes one AI image in the background, apart from any request, so nobody has to wait for it. One runs per image, under
 * the image's own id. */
export class DesignImageWorkflow extends WorkflowEntrypoint<DesignImagesEnvironment> {
  async run({ payload }: WorkflowEvent<{ id: string }>, step: WorkflowStep) {
    await makeDesignImage(this.env, payload.id, workflowSteps(step));
  }
}
