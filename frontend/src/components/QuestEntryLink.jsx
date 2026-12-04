import { Link } from 'react-router-dom';
import { useDesktopFullscreen } from '../experience/fullscreen.js';

export default function QuestEntryLink({ onClick, ...props }) {
  const fullscreen = useDesktopFullscreen();
  return <Link {...props} to="/#quest-section" state={{ enterQuest: true }} onClick={event => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
    fullscreen?.enter();
  }} />;
}
