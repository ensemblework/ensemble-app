import { boardKeys } from '../hub/boards';
import { liveJobKeys } from '../hub/boards-jobs';
import { labelKeys } from '../hub/labels';
import { pageKeys } from '../hub/pages';
import { taskKeys } from '../hub/pages-task';
import { projectKeys } from '../hub/projects';
import { whiteboardKeys } from '../hub/whiteboards';
import type { AreaEvents } from './types';
import { diagramKeys } from '../hub/diagrams';
import { meetingKeys } from '../hub/meetings';
import { DIAGRAM_MODELS, PAGE_MODELS, PROJECT_MODELS, WORK_MODELS, forModels } from './models';

/**
 * Pages and Boards. A `page` save from elsewhere refetches the open page: with no edits on the
 * phone it shows the newer version; with edits it keeps them, and the next save finds the conflict
 * (src/api/hub/pages-draft.ts). Board moves, new tasks and label changes refresh boards and the tree;
 * a project changed elsewhere (`context`, kind `project`) refreshes Projects, and a task refreshes its project.
 * A whiteboard made, renamed, archived or given a new list picture elsewhere (`whiteboard`) refreshes
 * Whiteboards; an open board's ink follows `drawing.changed` through its own sync (`drawing-notices.ts`).
 */
export const pagesEvents: AreaEvents = {
  hub: {
    page: [pageKeys.all, boardKeys.all],
    board: [boardKeys.all, pageKeys.directories()],
    labels: [labelKeys.all, boardKeys.all, pageKeys.all],
    task: [boardKeys.all, taskKeys.all, pageKeys.directories(), projectKeys.all],
    context: [projectKeys.all],
    deliverable: [projectKeys.all],
    // A run starting, finishing or pausing changes a card's "Codex is working" and the page's owner.
    workspace: [liveJobKeys.all, taskKeys.all],
    agent: [liveJobKeys.all, taskKeys.all],
    // The lists and the boards; each list picture is keyed by its seq, so only a changed one is fetched.
    whiteboard: [whiteboardKeys.lists(), whiteboardKeys.details()],
  },
  node: {},
  // Any write the pages, boards and projects show, even one whose writer sent no event (an agent editing a page).
  models: {
    ...forModels(PAGE_MODELS, [pageKeys.all, boardKeys.all]),
    task: [boardKeys.all, taskKeys.all, pageKeys.directories(), projectKeys.all],
    pageBoard: [boardKeys.all, pageKeys.directories()],
    boardLabel: [labelKeys.all, boardKeys.all, pageKeys.all],
    ...forModels(PROJECT_MODELS, [projectKeys.all]),
    ...forModels(WORK_MODELS, [liveJobKeys.all, taskKeys.all]),
    ...forModels(DIAGRAM_MODELS, [diagramKeys.all]),
    meetingNote: [meetingKeys.all],
  },
};
