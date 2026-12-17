# Taym's App — Smooth motion system

The approved motion direction is **Smooth**: calm, responsive, natural, and unobtrusive. Preserve all existing visual styling, content and navigation behavior.

## Implementation
- Use the existing Motion for React package, plus native CSS for simple controls.
- Shared source: `lib/motion.ts` and matching CSS tokens in `app/globals.css`.
- Quick feedback: 120 ms; ordinary transitions: 230 ms; special movements: about 320 ms. Use `QUICK`, `SMOOTH`, `SPRING` and `TAP` rather than new arbitrary timing.
- Press scale: 0.98. Mark Motion-managed buttons/links `data-motion-press` to avoid double scaling. Ordinary buttons use the CSS base press treatment.
- List entrances: 6 px distance, bounded stagger (maximum 60 ms). Do not replay entrances on every data refresh or checkbox action.
- Move/settle together; use interruptible animation controls for gestures. Never add timeouts just to finish an animation before an action or navigation.
- Use transform/opacity where possible. Animate layout only where the existing UI genuinely changes size, and do not animate entire long lists.
- Progress updates use smooth interpolation; do not animate a count from zero again after navigation.
- Use calm modal entrances; keep dismissal immediate and preserve focus, existing scroll and dialog semantics. Use AnimatePresence only for safe exits that do not defer task actions.
- Respect OS reduced-motion preferences in MotionConfig, CSS, and imperative animations. Avoid decorative continuous movement.
- Reserve more expressive physics for meaningful achievements; keep celebrations brief.
- No new animation dependencies, network calls, or data/schema changes.

## Regression checklist
Home launch/back; school week navigation, notes, completion, progress and save failures; day drag and rescheduling; library book selection, swipe and save; quest filters, badge dialog and progress; parent controls; reduced motion; mobile and tablet touch. Test production builds before release.
