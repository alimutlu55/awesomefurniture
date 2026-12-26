import type { PlacedPiece } from '../../furniture/domain/placed-piece';
import { inTheWay } from '../../layout/domain/drawings/obstacles';
import type { Mover } from '../../room/domain/collidable';
import { toldBy } from '../../checks/domain/drawings/told-by';
import { roomDoorOperation } from '../../room/domain/door-operation';
import { intersects } from '../../basics/domain/drawings/overlap';
import { plan } from '../../basics/domain/drawings/plan-point';
import type { Studio } from '../../design/domain/studio/studio';
import { type DrawingIssue, type Item, note } from '../../basics/domain/drawings/drawing';
import { pieceOperations } from './plan-operations';
import { clearanceRule, tightestPerPair, workedBetween, type ClearanceProfile } from '../../checks/domain/drawings/walking-space';
import { wallGeometry } from '../../layout/domain/room-pieces';

import type { StudioContext } from '../../catalogue/domain/studio-context';

export function planClearances(studioCtx: StudioContext, studio: Studio | undefined, pieces: readonly PlacedPiece[], profile: ClearanceProfile = 'project'): { items: Item[]; checks: string[]; issues: DrawingIssue[] } {
  const rule = clearanceRule(profile), issues: DrawingIssue[] = [];
  const operations = new Map(pieces.map(p => [p.id, pieceOperations(studioCtx, p, pieces)]));
  // The plan is measured to the walls and to the furniture, as a door's swing is; what stands loose is only drawn.
  const builtIn = (mover: Mover) => toldBy('swing', inTheWay(studioCtx, mover, studio, pieces));
  const solids = builtIn('front'), items: Item[] = [], checks: string[] = [];
  for (const gap of tightestPerPair(pieces, builtIn('person'))) {
    const { from, to, distance, piece } = gap, n = Math.hypot(to.x - from.x, to.y - from.y);
    if (distance > 0) items.push({ kind: 'dims', origin: from, dir: { x: (to.x - from.x) / n, y: (to.y - from.y) / n },
      side: 1, row: 0, clear: 0, stops: [0, distance] });
    const targetPiece = pieces.find(p => gap.target.owners.includes(p.id));
    const working = workedBetween(piece, targetPiece);
    const required = working ? rule.workAisle : rule.walkway, kind = working ? 'work-aisle' : 'walkway';
    const at = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    items.push(note(at, (working ? 'Work aisle ' : 'Walkway ') + distance + ' mm'));
    if (distance < required) {
      const message = piece.mark + ' aisle clearance ' + distance + ' is below the ' + required + ' review reference';
      checks.push(message);
      issues.push({ id: kind + ':' + piece.id, kind, severity: 'warning', message, at, measured: distance, required,
        marks: [piece.mark, ...(targetPiece ? [targetPiece.mark] : [])], rule: rule.source });
    }
  }
  for (const p of pieces) {
    const clashes = new Set<string>();
    for (const operation of operations.get(p.id)!) for (const solid of solids) {
      if (solid.owners.includes(p.id) || solid.bottom >= operation.top || solid.top <= operation.bottom) continue;
      if (intersects(operation.points, solid.points)) clashes.add(solid.owners.length ? pieces.find(q => q.id === solid.owners[0])!.mark : solid.of.id);
    }
    for (const target of clashes) {
      const message = p.mark + ' opening envelope meets ' + target;
      checks.push(message); issues.push({ id: 'operation:' + p.id + ':' + target, kind: 'operation', severity: 'warning', message,
        marks: [p.mark, target].filter(m => pieces.some(q => q.mark === m)), at: plan(p.x, p.z), rule: 'Opening envelope against static geometry' });
    }
  }
  for (const wall of studio?.walls ?? []) {
    const g = wallGeometry(studio!, wall);
    if (!g) continue;
    const { line: l } = g;
    const at = (t: number, n: number) => plan(l.a.x + l.ux * t + l.nx * n, l.a.z + l.uz * t + l.nz * n);
    for (const door of g.openings.filter(o => o.kind === 'door')) {
      if (!door.hinge || !door.swing) {
        issues.push({ id: 'handing:' + door.id, kind: 'unconfirmed', severity: 'review', marks: [],
          message: 'Door ' + door.id + ': confirm hinge side and opening direction in the door Size panel',
          at: at(door.offset, wall.thickness / 2), rule: 'Room door operation is unconfirmed' });
        continue;
      }
      const operation = roomDoorOperation(at, door.offset - door.width / 2, wall.thickness / 2, door.width, door.height, door.hinge, door.swing);
      for (const piece of pieces) if (operations.get(piece.id)!.some(moving => moving.bottom < door.sill + door.height
        && moving.top > door.sill && intersects(operation.points, moving.points))) {
        issues.push({ id: 'simultaneous:' + door.id + ':' + piece.id, kind: 'simultaneous', severity: 'review', marks: [piece.mark],
          message: 'Door ' + door.id + ' / ' + piece.mark + ': opening envelopes intersect during simultaneous use',
          at: at(door.offset, wall.thickness / 2), rule: 'Confirmed room-door and cabinet moving-front envelope review' });
      }
      const clashes = new Set<string>();
      for (const solid of solids) {
        if (solid.top <= door.sill || solid.bottom >= door.sill + door.height) continue;
        if (intersects(operation.points, solid.points)) clashes.add(solid.owners.length ? pieces.find(p => p.id === solid.owners[0])!.mark : solid.of.id);
      }
      for (const target of clashes) {
        const message = 'Door ' + door.id + ' opening envelope meets ' + target;
        checks.push(message); issues.push({ id: 'door:' + door.id + ':' + target, kind: 'operation', severity: 'warning', message,
          marks: pieces.filter(p => p.mark === target).map(p => p.mark), at: at(door.offset, wall.thickness / 2), rule: 'Confirmed door handing' });
      }
    }
  }
  for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) {
    const a = pieces[i]!, b = pieces[j]!;
    if (!operations.get(a.id)!.some(x => operations.get(b.id)!.some(y => x.bottom < y.top && y.bottom < x.top && intersects(x.points, y.points)))) continue;
    const message = a.mark + ' / ' + b.mark + ': opening envelopes intersect during simultaneous use';
    issues.push({ id: 'simultaneous:' + a.id + ':' + b.id, kind: 'simultaneous', severity: 'review', message, marks: [a.mark, b.mark],
      at: plan((a.x + b.x) / 2, (a.z + b.z) / 2), rule: 'Simultaneous moving-front envelope review' });
  }
  return { items, checks, issues };
}
