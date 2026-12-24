// Keadaan navigasi sebagai fungsi murni, diuji dengan Node.
//   tab: 'home' | 'collections' | 'downloads' | 'settings'   (navigasi bawah)
//   homeTab: 'local' | 'liked' | 'feed'                      (tab atas di Beranda)
//   stack: [{ key, name, params }]                           (layar di atas tab)

export const initialNav = () => ({ tab: 'home', homeTab: 'feed', stack: [], seq: 0 });

export function navReducer(state, action) {
  switch (action.type) {
    case 'open': {
      const seq = state.seq + 1;
      const entry = {
        key: `${action.name}-${seq}`,
        name: action.name,
        params: action.params || {},
      };
      return { ...state, seq, stack: [...state.stack, entry] };
    }
    case 'back':
      if (state.stack.length) return { ...state, stack: state.stack.slice(0, -1) };
      if (state.tab !== 'home') return { ...state, tab: 'home' };
      if (state.homeTab !== 'feed') return { ...state, homeTab: 'feed' };
      return state;
    case 'tab':
      return { ...state, tab: action.tab, stack: [] };
    case 'homeTab':
      return { ...state, tab: 'home', homeTab: action.homeTab, stack: [] };
    default:
      return state;
  }
}

/** false: tombol Kembali menutup aplikasi. */
export const canGoBack = (s) => s.stack.length > 0 || s.tab !== 'home' || s.homeTab !== 'feed';
