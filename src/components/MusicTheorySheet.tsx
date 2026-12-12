import { ModalFormShell } from '@/components/ui';
import { MusicTheoryContent } from '@/components/MusicTheoryContent';

export function MusicTheorySheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  return (
    <ModalFormShell visible={visible} title="Music Theory" onClose={onClose}>
      <MusicTheoryContent />
    </ModalFormShell>
  );
}
