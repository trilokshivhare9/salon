import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';

interface ServiceDeleteDialogProps {
  open: boolean;
  serviceName: string;
  submitting?: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function ServiceDeleteDialog({
  open,
  serviceName,
  submitting = false,
  onClose,
  onConfirm,
}: ServiceDeleteDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Delete Service?"
      subtitle={serviceName}
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-xl border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <p className="leading-snug">
            This removes <strong>{serviceName}</strong> from your WhatsApp menu and detaches stylist links. Deletion is automatically blocked if there are active upcoming or in-chair appointments using this service.
          </p>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={submitting} onClick={onClose}>
            Keep Service
          </Button>
          <Button
            variant="danger"
            loading={submitting}
            onClick={() => void onConfirm()}
          >
            Delete Service
          </Button>
        </div>
      </div>
    </Modal>
  );
}
