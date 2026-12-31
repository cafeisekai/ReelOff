// expo-secure-store tiruan: di sessionStorage, supaya bertahan saat halaman dimuat ulang tetapi tidak
// tercampur dengan AsyncStorage (localStorage). window.__brankasRusak = true membuat simpan gagal.
export const getItemAsync = async (key) => sessionStorage.getItem(key);
export const setItemAsync = async (key, value) => {
  if (window.__brankasRusak) throw new Error('brankas');
  sessionStorage.setItem(key, value);
};
export const deleteItemAsync = async (key) => {
  if (window.__brankasRusak) throw new Error('brankas');
  sessionStorage.removeItem(key);
};
