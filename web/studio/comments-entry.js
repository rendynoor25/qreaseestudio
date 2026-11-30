import {
  commentTargetObjects, commentTargetName, renderComments, focusCommentTarget,
  toggleComments, closeCommentComposer, showObjectMenu, showSectionMenu,
  hideObjectMenu, drawCommentPins, commentPinAt
} from './comments.js';

// Keep the legacy concatenated files working while comments are migrated.
Object.assign(window, {
  commentTargetObjects, commentTargetName, renderComments, focusCommentTarget,
  toggleComments, closeCommentComposer, showObjectMenu, showSectionMenu,
  hideObjectMenu, drawCommentPins, commentPinAt
});
