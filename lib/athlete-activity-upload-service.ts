import { athleteFitImportService } from './athlete-fit-import-service.ts';
import { athleteGpxImportService } from './athlete-gpx-import-service.ts';
import { athleteTcxImportService } from './athlete-tcx-import-service.ts';
import type { ActivityUpload } from './tcx-upload.ts';

const importers = { fit: athleteFitImportService, tcx: athleteTcxImportService };

export function activityUploadForAthlete({ athleteId, upload }: { athleteId: number; upload: ActivityUpload }) {
  const { bytes, confirmed } = upload;
  if (upload.format === 'gpx') {
    const { sport } = upload;
    return {
      preview: () => athleteGpxImportService.preview(athleteId, bytes, sport),
      import: (pairingSessionId: number | null) => athleteGpxImportService.import(athleteId, bytes, sport, confirmed, pairingSessionId),
    };
  }

  const importer = importers[upload.format];
  return {
    preview: () => importer.preview(athleteId, bytes),
    import: (pairingSessionId: number | null) => importer.import(athleteId, bytes, confirmed, pairingSessionId),
  };
}
