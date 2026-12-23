import { PLATFORM_STUDIO, withStamp } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import type { Parameter } from '../../src/furniture/domain/construction/parameter-registry';
import { PARAMETERS } from '../../src/furniture/domain/construction/parameters';
import { familyDefault, type MethodRegistry } from '../../src/catalogue/domain/construction/method-registry';
import { pieceMethods, savedMethod, withMethod } from '../../src/furniture/domain/construction/piece-methods';
import { certifyMethod } from '../../src/setup/domain/construction/method-certify';
import { FURNITURE, furnitureModule } from '../../src/furniture/domain/furniture';
import { HARDWARE } from '../../src/catalogue/domain/hardware/hardware-registry';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { stampNewPiece } from '../../src/furniture/domain/catalog/stamp';
import { createProject } from '../../src/design/domain/project/project';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { nothingChosen, startingScene } from '../../src/editing/application/projects/editor-scene';
import { businessProfileSchema } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { completeProfile } from '../helpers/complete-profile';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';

/** A business profile the walk adds its `methods` choice to (a fixture in tests/fixtures/businesses/), with its assets. */
export interface WalkProfile {
  readonly name: string;
  readonly profile: { readonly schemaVersion: number } & Readonly<Record<string, unknown>>;
  readonly assets?: string;
}

export interface MethodWalkOptions {
  /** The parameter registry the family's own parameters are in, gated by `registry` (`gateByMethods`). */
  readonly parameters?: readonly Parameter[];
  /** The designs certification builds each method into; by default a new piece of each kind the family applies to. */
  readonly designs?: readonly EditorDesign[];
  /** The profiles that offer each method in turn; by default a profile with nothing else in it. */
  readonly profiles?: readonly WalkProfile[];
  /** What a profile that starts pieces with a method states beside it, by the method's key (a height its hardware is sold in). */
  readonly starting?: Readonly<Record<string, object>>;
}

/**
 * Takes every method of `family` through every place that uses it, in numbered steps; a missing one fails with the
 * method and the step named (`<family>/<method>: <step>`), as the hardware and fitting walks do. A family is added
 * with nothing but entries when this passes.
 */
export function walkMethodFamily(
  registry: MethodRegistry, family: string, models: Readonly<Record<string, unknown>>, options: MethodWalkOptions = {},
) {
  const parameters = options.parameters ?? PARAMETERS, registries = { methods: registry, parameters };
  const kinds = FURNITURE.filter(module => registry.family(family).appliesTo(module));
  assert.ok(kinds.length, `${family}: the family applies to at least one kind of furniture`);
  const designs = options.designs ?? kinds.map(module => module.newDesign(PLATFORM_STUDIO));
  const profiles = options.profiles ?? [{ name: 'plain', profile: { schemaVersion: 1 } }];

  for (const method of registry.methodsOf(family)) {
    const at = `${family}/${method.key}`;
    // The kinds the method builds (B28: a frame is not offered under a kitchen unit). The others keep the family's default,
    // which the profile allows beside it, so each kind still has a method.
    const own = kinds.filter(module => registry.applies(method, module)), others = kinds.filter(module => !own.includes(module));
    assert.ok(own.length, `${at}: the method applies to at least one kind of furniture`);
    const allow = [...new Set([method.key, ...others.map(module => familyDefault(registry.family(family), module.key)!)])];
    const choice = { [family]: { allow, defaults: Object.fromEntries(own.map(module => [module.key, method.key])) } };
    for (const { name, profile, assets } of profiles) {
      const where = `${at} (${name})`;
      // 1. A profile offers it.
      // B91: the profile made complete under the walk's registries, with the family's choice.
      const parsed = businessProfileSchema(registries).safeParse(completeProfile({ ...profile, ...options.starting?.[method.key], methods: choice }, registries));
      assert.ok(parsed.success, `${where}: 1. a profile offers it (${JSON.stringify(parsed.error?.issues)})`);
      const result = resolveCatalog(parsed.data as never, { business: name, registries, assets });
      assert.ok(result.ok, `${where}: 1. a profile offers it (${JSON.stringify(!result.ok && result.problems)})`);
      const port = studioContext(result.catalog), known = studioContext(result.catalog);
      const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: known });
      const { deserializeProject, serializeProject } = createProjectCodec({ studioCtx: known });
      assert.deepEqual(port.offeredMethods(family).map(entry => entry.key),
        registry.methodsOf(family).map(entry => entry.key).filter(key => allow.includes(key)), `${where}: 1. a profile offers it`);

      // 2. The stamp gives it: written where the new piece would not already read it (D3), so a family's default is not.
      const stamped = own.map(module => {
        const { design } = stampNewPiece(withStamp(known, port.stamp), module.newDesign(known));
        assert.equal(pieceMethods(design, registry)[family], method.key, `${where}: 2. the stamp writes it (${module.key})`);
        const read = familyDefault(registry.family(family), module.key) === method.key ? undefined : method.key;
        // A family saved in a field of its own (`savedAs`) keeps every piece's method there; any other writes it only where it differs.
        if (!registry.family(family).savedAs) assert.equal(design.construction?.methods?.[family], read, `${where}: 2. the stamp writes it only where it differs (${module.key})`);
        else assert.equal(design.construction?.methods?.[family], undefined, `${where}: 2. the stamp keeps it in its own field (${module.key})`);
        return design;
      });

      // 3. The codec saves and reads it.
      const scene = startingScene();
      stamped.forEach((state, i) => scene.wardrobes.push({ id: i + 1, name: `Piece ${i + 1}`, x: i * 300, y: 0, z: 0, angle: 0, state: state as EditorDesign, chosen: nothingChosen() }));
      const read = deserializeProject(serializeProject(sceneToProject(createProject('walk', 'Walk'), scene), registry), registry);
      read.wardrobes.forEach((wardrobe, i) => {
        assert.equal(savedMethod(wardrobe, registry.family(family)), savedMethod(stamped[i]!, registry.family(family)), `${where}: 3. the codec saves and reads it`);
      });

      // 4. pieceMethods reads it.
      for (const { state } of projectToScene(read)!.wardrobes) {
        assert.equal(pieceMethods(state, registry)[family], method.key, `${where}: 4. pieceMethods reads it`);
      }
    }

    // 5. Its parameters exist and apply only with it.
    const pieces = own.map(module => withMethod(module.newDesign(PLATFORM_STUDIO), family, method.key, registry));
    for (const key of method.parameters) {
      const parameter = parameters.find(entry => entry.key === key);
      assert.ok(parameter, `${at}: 5. its parameter ${key} exists in the parameter registry`);
      assert.ok(pieces.some(piece => parameter.appliesTo(piece, PLATFORM_STUDIO)), `${at}: 5. its parameter ${key} applies with it`);
      for (const other of registry.methodsOf(family)) {
        if (other.key === method.key || other.parameters.includes(key)) continue;
        // Only on the kinds the other method builds: elsewhere a piece saved with it reads the default.
        const either = pieces.filter(piece => registry.applies(other, furnitureModule(piece)));
        assert.ok(!either.some(piece => parameter.appliesTo(withMethod(piece, family, other.key, registry), PLATFORM_STUDIO)),
          `${at}: 5. its parameter ${key} does not apply with ${other.key}`);
      }
    }

    // 6. Its hardware keys exist in HARDWARE.
    for (const key of method.hardware) {
      assert.ok(HARDWARE.some(entry => entry.key === key), `${at}: 6. its hardware ${key} is in HARDWARE`);
    }

    // 7. Its model3d key is in the models.
    assert.ok(Object.hasOwn(models, method.model3d), `${at}: 7. its 3D model key ${method.model3d} has a builder`);

    // 8. certifyMethod passes.
    const findings = certifyMethod(PLATFORM_STUDIO, registry, family, method.key, designs).map(defect => `${defect.kind}: ${defect.what}`);
    assert.deepEqual(findings, [], `${at}: 8. certifyMethod passes`);
  }
}
