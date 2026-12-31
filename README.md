# Airtable clone

A learning clone of [airtable.com](https://www.airtable.com): the logged-out marketing pages, sign-up / login,
the home page with bases, and the grid view inside a base, built to look and behave like the real site.
Every colour, size and hover state is measured from airtable.com with Playwright.

## Stack

- **pnpm monorepo**: `apps/web` (Next.js 16, React 19), `apps/api` (NestJS 11), `packages/contract` (shared ts-rest + zod API contract)
- **Database**: PostgreSQL with Prisma 6
- **Data fetching**: TanStack Query (later TanStack Table + Virtual for the grid, dnd-kit for drag and drop)
- **Loading states**: skeletons (Next.js `loading.tsx` for pages, TanStack `isPending` for parts of a page)
- **Search**: PostgreSQL full-text search (`tsvector`, GIN index, `ts_rank`) plus `pg_trgm` for substring matching
- **AI**: a chatbot on Claude Haiku (`@anthropic-ai/sdk`) that can read and edit your base
- **Hosting**: Railway (web, API and Postgres)

## Roadmap

### Phase 1: logged out

- [x] 1. Monorepo skeleton (Next.js web + NestJS API)
- [x] 2. Prisma + Postgres + User table
- [x] 3. Shared ts-rest contract + TanStack Query health check
- [x] 4. Railway deploy (web, API, Postgres)
- [x] 5. Design tokens (Airtable's colours, spacing, type, Archivo font)
- [x] 6. Shared components (Button, Skeleton)
- [x] 7. Top menu (sticky, collapsing logo)
- [x] 8. Top menu dropdowns (Platform, Solutions, Resources)
- [x] 9. Homepage hero
- [x] 10. Homepage content sections (part 1)
- [x] 11. Homepage content sections (part 2)
**Noteable feature: the videos will check if your windows' animation effects settings are on/off then will decide to play the videos or not**
- [x] 12. Footer
- [x] 13a. Airtable Platform page (`/platform`, with Airtable's "Season" header and footer)
- [x] 13b. AI Plays page (`/ai-plays`, with a working filter)
- [x] 14. Sign-up page
- [x] 15. Login page
- -------------------------------------------------------------------Day 1 progress---------------------------------------------------------------------
- [x] 16. Google login + dev login
- [x] 17. Current user (me) + logout

### Phase 2: home (logged in)

- [x] 18. App shell
- [x] 19. Top bar + account menu
- [x] 19b. Account + workspace settings pages 
- [x] 20. Base model + base cards (with skeletons)
- [x] 21. Create a base
- [x] 22. Rename a base
- [x] 23. Star a base
- [x] 24. Delete a base
- [x] 25. Home search (live results dropdown, full-text search)

### Phase 3: inside a base

- [x] 26. Table / Field / Record models (jsonb)
- [x] 27. Field zod schemas
- [x] 28. Base header
- [x] 29. Table tabs
- -------------------------------------------------------------------Day 2 progress---------------------------------------------------------------------
- [x] 30. View sidebar
- [x] 31. Toolbar
- [x] 32. Read-only grid (TanStack Table)
- [x] 33. Virtualization (TanStack Virtual)
- [x] 34. Add a row
- [x] 35. Edit a cell
- [x] 36. Delete rows
- [x] 37. Resize columns
- [x] 38. Keyboard navigation
- [x] 39. Selection styles
- [x] 40. Add-field menu
- [x] 41. Text + number fields
- -------------------------------------------------------------------Day 3 progress---------------------------------------------------------------------
- [x] 42. Checkbox + single select fields
- [x] 43. Date field, User field, multiple select, phone number, email, URL, created time, last modified time
- [x] 44. Edit / delete a field
- [x] 45. Hide fields
- [x] 46. Sort
- [x] 46.1: freeze columns bar
- [x] 46.2: optimistic loading
- [x] 47. Filter
- [x] 48. Group
- [x] 49. Search in view (`pg_trgm` + full-text search)
- [x] 50. Expanded record
- [x] 50.1: insert record above/ below + duplicate record
- -------------------------------------------------------------------Day 4 progress (finished)-----------------------------------------------------------

**TanStack features**

lib/bases/useBases - cache
homebases, appsidebar, searchdialog calls for [bases] -> same cache entry -> update at the same time --- tanstack query
ex: star 1 base, và update cả trang home lẫn sidebar

createbasedialog.tsx - "isPending" 
disable button -> double click nút create không tạo ra 2 base cùng 1 lsuc

usebasesearch.tsx , useGridRecordsColumnsAndFind.ts:74 - placeholderData: keepPreviousData,
khi search/ sort, input cũ vẫn hiện ở đấy cho đến khi hoàn thành thay vì quay về skeleton screen
vd: sort 1 lần xong trong khi đang sort lần 2 thì màn hình sẽ hiện sort lần 1.

optimistic ui list : useupdatecells, userecords, usestarbase, usedeleterecords


lib/base/usestarbase - rollback failed optimistic edit
lưu trước khi thay đổi (onMutate), nếu trigger "onError" thì sẽ kích hoạt "cancelQueries": vẫn revert change mà không phải tải lại page, thông tin lỗi không lan ra các file khác

lib/records/useRecords.ts - highload requirement:

  queryKey: ['tables', tableId, 'records', query.sort, query.filter, page],
    queryFn: async ({ signal }) => {
      const res = await browserApi.tables.records({
        params: { id: tableId },
        query: {
          offset: page * PAGE_SIZE,
          limit: PAGE_SIZE,

-> chia mỗi 100 rows thành 1 page ảo, table sẽ không bao giờ lấy cả 100k rows mà lấy từng page, và mỗi page có cache entry riêng. 
đồng thời tạo cache riêng cho mỗi lần sort/ filter, nếu apply lại sort/filter settings đấy trong staletime thì sẽ hiện ngay lập tực





### Phase 4: sharing, Kanban and the AI chatbot ( personal scope)
- [ ] 53. Permissions
- [ ] 54. Admin page
- [ ] 57. Chatbot panel
- [ ] 58. Chatbot API route (Claude Haiku)
- [ ] 59. Streaming replies
- [ ] 60. Base context
- [ ] 61. Read tools (record search reuses lesson 49's full-text search)
- [ ] 62. Write tools with confirmation

Not in scope (visible but decorative): Automations, Interfaces, Forms, and dismissible promos and popups.
