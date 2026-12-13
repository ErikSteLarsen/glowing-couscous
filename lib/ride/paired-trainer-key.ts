export const pairedTrainerKey = 'tempo:ride:paired-trainer';

/** Hide the complete Home guide on first paint while the trainer store hydrates. */
export const pairedTrainerBootScript = `(() => {
  try {
    const trainer = JSON.parse(localStorage.getItem('${pairedTrainerKey}'));
    if (trainer && typeof trainer.name === 'string' && trainer.name && typeof trainer.id === 'string' &&
        trainer.id && Number.isFinite(trainer.pairedAt) && trainer.pairedAt > 0) {
      document.documentElement.dataset.pairedTrainerAtBoot = '';
    }
  } catch {}
})()`;
