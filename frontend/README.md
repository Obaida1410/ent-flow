# ENT Flow - Frontend

React 18 + Vite. This folder is everything the browser shows: the sign-in page, the sidebar and top bar, every page for every role, and the shared components the pages are built from.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173 (the backend must run on port 4000)
npm run build    # production build in dist/
npm test         # unit tests in tests/ (Node's built-in test runner)
```

## How the app is organised

| Folder / file | What it does |
|---|---|
| `src/App.jsx` | Decides what to show: loading screen, sign-in, the patient app, or the staff frame with the open page. |
| `src/menus.js` | The sidebar menu for each role (doctor, nurse, receptionist, admin). |
| `src/useNavigation.js` | Keeps the open page in the browser history, so Back and Forward work. |
| `src/services/api.js` | The **only** file that talks to the backend. |
| `src/context/` | The signed-in user (`AuthContext`) and the selected patient (`ClinicContext`). |
| `src/components/` | Shared pieces: layout, dialogs, toasts, alerts panel, dropdowns with autocomplete, charts. |
| `src/pages/<role>/` | One file per page, grouped by role. |
| `tests/` | Unit tests for logic that does not need a browser. |

## Three ideas worth knowing

**1. Pages are found automatically.** `App.jsx` uses `import.meta.glob` to load every page file that exists. A page only appears in the sidebar if its file is in the code, so each team member could merge their part on its own without editing `App.jsx`.

**2. The access token stays in memory.** `api.js` never stores the token in `localStorage`. When a request answers 401, it renews the token once with the refresh cookie and tries again.

**3. Alerts open only on demand.** Clinical alerts collect under the **Alerts** button instead of popping up, to avoid alert fatigue (Lecture 6).

## Autocomplete ranking

Every dropdown filters its list locally (instant, no server call). Matches are ranked: exact -> starts with -> a word starts with -> contains -> ENT abbreviation (e.g. OME) -> one typo. If nothing matches, the closest values are offered so the list is never empty. The rules are tested in `tests/autocomplete.test.js`.
