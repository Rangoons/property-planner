import { dismissExportReminder, exportProject, useExportStatus } from '../store';

/** A gentle, dismissable nudge to export, a week after the last one. */
export function ExportReminder() {
  const { remind, label } = useExportStatus();
  if (!remind) return null;
  return (
    <div className="export-reminder" role="status">
      <span>
        {label}. Browsers can clear saved data, so it’s worth keeping a copy.
      </span>
      <button
        type="button"
        className="primary"
        onClick={() => {
          void exportProject().catch((error: unknown) => {
            console.error('Export failed', error);
            alert('The project could not be exported.');
          });
        }}
      >
        Export now
      </button>
      <button type="button" className="link-button" onClick={dismissExportReminder}>
        Not now
      </button>
    </div>
  );
}
