# Canvas and Office interaction audit

Date: 2026-08-02

## Shared interaction path

All DOM-backed canvas objects now sit inside `CanvasObjectShell`. The shell owns selection, pointer capture, exact grab offsets, object mode, edit mode, double-click/double-tap entry, Escape/Done exit, keyboard movement, touch targets, temporary transforms and the single final commit. Interactive content is covered in object mode and exposed only in edit mode. A small zoom-stable drag strip keeps movement available while editing.

`CanvasBoard` keeps the existing operation/offline system. DOM objects move through a `translate3d` draft and commit one position at pointer-up. Drawings and shapes use direct SVG transforms and commit once. Drawings now persist a container `x/y` offset, so moving a 10,000-point stroke does not rewrite or serialise its point array.

## Object inventory

| Object | Renderer | Movement path | Edit/content behavior |
|---|---|---|---|
| Sticky note | `StickyNote` | shared shell/body | textarea in edit mode |
| Text box | `TextBox` | shared shell/body/drag strip | explicit edit mode, text selection, Done/Escape |
| Drawing/highlighter/marker/pen | SVG in `CanvasBoard` | grouped SVG transform, final `x/y` offset | vector points preserved |
| Shape/line/arrow | SVG in `CanvasBoard` | direct group transform, final geometry | shared selection/resize/rotation overlays |
| Image | `ImageObject` | shared shell | decoded image remains mounted |
| Video | `VideoObject` | shared shell/drag strip | controls exposed in edit mode; playback state remains mounted |
| Voice note/audio | `VoiceNotePlayer` | shared shell | player exposed in edit mode |
| PDF | `PdfObject` | shared shell/drag strip | iframe shielded in object mode; page state remains mounted |
| Legacy document | `FloatingDoc` | shared shell/drag strip | rich editor exposed in edit mode |
| Legacy spreadsheet | `FloatingSheet` | shared shell/drag strip | grid exposed in edit mode |
| Office document/spreadsheet/presentation | `OfficeObject` | shared shell/drag strip | preview-only object mode; lazy embedded/focus editor |
| Checklist | `ChecklistObject` | shared shell | controls exposed in edit mode |
| Task | `TaskObject` | shared shell | task controls/details in edit mode |
| Timer/poll widgets | `WidgetObject` | shared shell | controls exposed in edit mode |
| Graph/chart | `GraphObject` | shared shell/drag strip | graph controls in edit mode |
| Code panel | `CodePanelObject` | shared shell/drag strip | editor controls in edit mode |
| Timeline | `TimelineObject` | shared shell/drag strip | milestone controls in edit mode |
| Group/frame organization | `GroupObject` and frame systems | grouped object path | child objects retain their renderers |
| Pinned comments | `PinnedComment` | anchored comment path | comment actions only |

Marquee selection uses geometry, not DOM hit targets, so every positioned object, rotated object, shape and drawing can be selected. Left-to-right selection contains; right-to-left selection intersects. Resize handles use 5 px desktop/7 px coarse-pointer visible squares with 18 px/30 px transparent hit areas, all stable in screen space.

## Diagnostics and performance budgets

Append `?canvasPerf=1` to a canvas URL to display frames per second, input-to-first-frame latency, long frames, resource requests per drag and object count. Normal object dragging must produce zero resource requests and one final persistent operation. Viewport culling keeps off-screen heavy objects out of the render set; inactive Office objects never initialise an editor.

## Remaining device/service validation

The code and unit/browser suites validate interaction geometry and routes. Real 10,000-point drawing, large-workbook, cross-device touch and embedded-editor frame-time measurements still require representative physical devices and the configured staging Office service. These are release-gate checks, not claims made by the repository alone.
