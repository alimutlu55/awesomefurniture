// Writes public/llms.txt (the guide for AI agents) from the same code as window.furnidraw.help(), so the
// two never differ. Run after changing the guide or a registry: npm run agents:guide (a test checks they match).
import { writeFileSync } from 'node:fs';
import { agentGuide } from '../src/assistants/app/agent-api.ts';
import { platformStudio } from '../src/setup/domain/platform-catalog.ts';
writeFileSync('public/llms.txt', agentGuide({ studioCtx: platformStudio() }));
console.log('public/llms.txt written');
