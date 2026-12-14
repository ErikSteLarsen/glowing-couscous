import { createRoot } from 'react-dom/client';
import { IntervalForm } from '../../components/workout-creator/CreatorFields';
import '../../components/workout-creator/creator.css';

declare global { interface Window { added: unknown[] } }
window.added = [];

createRoot(document.getElementById('root')!).render(
  <IntervalForm ftp={250} initialPreset={0} destination="Goes at the start of the workout" onClose={() => {}}
    onAdd={(group) => { window.added.push(group); }} />,
);
