import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';

import NameForm from './NameForm';
import { useCollections } from '../../data/useCollections';
import Icon from '../../ui/Icon';
import Sheet, { SheetRow } from '../../ui/Sheet';
import { toast } from '../../ui/toast';

/**
 * Lembar bawah: centang koleksi tempat media disimpan, atau buat koleksi baru.
 * "Disukai" (tombol hati) ikut ada di daftar.
 */
export default function CollectionSaveSheet({ visible, item, onClose }) {
  const { collections, containing, toggleIn, create } = useCollections();
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!visible) setCreating(false);
  }, [visible]);

  const inIds = item ? containing(item.id) : [];

  const toggle = (collection) => {
    if (!item) return;
    Haptics.selectionAsync();
    const was = inIds.includes(collection.id);
    toggleIn(collection.id, item);
    toast(was ? `Dikeluarkan dari “${collection.name}”` : `Disimpan ke “${collection.name}”`);
  };

  const submit = (name) => {
    if (!item || !create(name, item)) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    toast(`Disimpan ke koleksi baru “${name}”`);
    setCreating(false);
  };

  return (
    <Sheet
      visible={visible}
      title="Simpan ke koleksi"
      onClose={onClose}
      footer={
        creating ? (
          <NameForm action="Buat" onSubmit={submit} />
        ) : (
          <SheetRow icon="add" title="Koleksi baru" onPress={() => setCreating(true)} />
        )
      }>
      {collections.map((c) => {
        const checked = inIds.includes(c.id);
        return (
          <SheetRow
            key={c.id}
            icon={c.builtin ? 'heart' : 'bookmark'}
            title={c.name}
            sub={`${c.keys.length} media`}
            onPress={() => toggle(c)}
            right={
              <Icon
                name={checked ? 'checkmark-circle' : 'ellipse-outline'}
                size={24}
                color={checked ? 'accent' : 'muted'}
              />
            }
          />
        );
      })}
    </Sheet>
  );
}
