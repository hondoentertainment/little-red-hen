// The only file that talks to Firebase. It is downloaded only when a project is configured.
import { firebaseConfig } from './firebase-config.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.14.1';

export const isConfigured = !Object.values(firebaseConfig).some((value) => /^YOUR_|YOUR_PROJECT/.test(value));

export async function openStore() {
  const [{ initializeApp }, fs] = await Promise.all([
    import(`${SDK}/firebase-app.js`),
    import(`${SDK}/firebase-firestore.js`),
  ]);
  const app = initializeApp(firebaseConfig);
  const db = fs.getFirestore(app);
  const rows = (snapshot) => snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));

  return {
    app,
    listShows: async (from = '') =>
      rows(await fs.getDocs(fs.query(fs.collection(db, 'shows'), fs.where('date', '>=', from), fs.orderBy('date')))),
    listWeekly: async () => rows(await fs.getDocs(fs.collection(db, 'weeklyEvents'))),
    save: (kind, id, data) =>
      id ? fs.updateDoc(fs.doc(db, kind, id), data) : fs.addDoc(fs.collection(db, kind), data),
    /** All or nothing, so a dropped connection cannot leave half a list. */
    addAll: (kind, records) => {
      const batch = fs.writeBatch(db);
      for (const record of records) batch.set(fs.doc(fs.collection(db, kind)), record);
      return batch.commit();
    },
    remove: (kind, id) => fs.deleteDoc(fs.doc(db, kind, id)),
  };
}

export async function openAuth(app) {
  const auth = await import(`${SDK}/firebase-auth.js`);
  const session = auth.getAuth(app);
  return {
    onChange: (callback) => auth.onAuthStateChanged(session, callback),
    signIn: (email, password) => auth.signInWithEmailAndPassword(session, email, password),
    signOut: () => auth.signOut(session),
  };
}
