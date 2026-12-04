import ScrollCodexPopup from './ScrollCodexPopup.jsx';

export default function ResumeCard({ powerup, onContinue, onOpenControls }) {
  return <ScrollCodexPopup powerup={powerup} onContinue={onContinue} onOpenControls={onOpenControls} />;
}
