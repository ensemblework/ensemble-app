import type { Task } from './pages-task';
import { applyTaskPatch, dateOnlyDue } from './pages-properties';

const task: Task = {
  id: 't1',
  title: 'A task',
  status: 'todo',
  owner: 'node',
  priority: 'p1',
  due: null,
  labels: [],
  sourceKind: 'manual',
  sourceUrl: null,
  nodeAssignee: { name: 'Scout' },
  assigneeNodeId: 'n1',
  assigneeRoomId: null,
  updatedAt: '2026-12-01T00:00:00.000Z',
};

describe('a task while its change saves', () => {
  it('shows the new status, priority, due date and labels at once', () => {
    const next = applyTaskPatch(task, { patch: { status: 'done', priority: 'p0', due: dateOnlyDue('2026-12-11'), labels: ['mobile'] } });
    expect(next).toMatchObject({ status: 'done', priority: 'p0', due: '2026-12-11T00:00:00.000Z', labels: ['mobile'] });
  });

  it('gives it to me, or to a crew by name', () => {
    expect(applyTaskPatch(task, { patch: { owner: 'me' } })).toMatchObject({ owner: 'me', nodeAssignee: null, assigneeNodeId: null });
    expect(applyTaskPatch({ ...task, owner: 'me' }, { patch: { assigneeNodeId: null, assigneeRoomId: 'r1' }, nodeName: 'Launch crew' })).toMatchObject({
      owner: 'node',
      assigneeRoomId: 'r1',
      nodeAssignee: { name: 'Launch crew' },
    });
  });
});
