// One icon from the sprite public/app/icons.svg (icons cut from airtable.com's own sprite).
// <use href="file#id"> draws a <symbol> from that file. The symbols have no colour of their own, so the
// CSS .app-icon { fill: currentColor } makes every icon take the text colour of its parent.
export type IconName =
  | 'List' | 'House' | 'Star' | 'Share' | 'UsersThree' | 'ChevronDown' | 'ChevronUp' | 'Plus' | 'Books' | 'BookOpen'
  | 'ShoppingBagOpen' | 'UploadSimple' | 'MagnifyingGlass' | 'Gift' | 'Question' | 'Bell' | 'Globe' | 'Omni'
  | 'GridFour' | 'ArrowUp' | 'Table' | 'Overflow'
  // account menu (lesson 19)
  | 'User' | 'Users' | 'Translate' | 'Palette' | 'EnvelopeSimple' | 'UpsellStar' | 'Link' | 'Wrench'
  | 'Trash' | 'SignOut' | 'AirtablePlusFill'
  // base cards + filter menu (lesson 20), Create dialog (lesson 21)
  | 'Database' | 'Check' | 'X'
  // base ⋯ menu (lesson 22)
  | 'PencilSimple' | 'Copy' | 'ArrowRight' | 'PaintBrushHousehold'
  // starred base (lesson 23), Trash restore spinner (lesson 24b)
  | 'StarFill' | 'CircleDashed'
  // base page header (lesson 28). AirtableMark is 200x170 (not square): in a square icon box it is centred.
  | 'ClockCounterClockwise' | 'SidebarPlay' | 'Coins' | 'AirtableMark' | 'ArrowLeftSmall'
  // table tabs: ⌄ menu, Add or import, all-tables list (lesson 29)
  | 'ArrowCircleUp' | 'EyeSlash' | 'FadersHorizontal' | 'Gantt' | 'Info' | 'Lock' | 'FileCsv' | 'ChevronRight'
  | 'DotsSixVertical'
  // view sidebar: view types, ⚙, view menu (lesson 30)
  | 'GridFeature' | 'Cog' | 'CalendarFeature' | 'GalleryFeature' | 'KanbanFeature' | 'TimelineFeature' | 'ListFeature'
  | 'Form' | 'RowsPlusBottom' | 'ArrowCircleDown' | 'Printer'
  // view toolbar + its popups, field type icons (lesson 31)
  | 'FunnelSimple' | 'Group' | 'ArrowsDownUp' | 'PaintBucket' | 'RowHeightSmall' | 'RowHeightMedium'
  | 'RowHeightLarge' | 'RowHeightExtraLarge' | 'WrapText' | 'ArrowSquareOut' | 'Lightning' | 'CodeSimple'
  | 'TextAlt' | 'Paragraph' | 'CaretCircleDown' | 'File' | 'ParagraphAi'
  // grid: row expand button, checkbox cells, Add… button (lesson 32)
  | 'ArrowsOutSimple' | 'CheckBold' | 'MagicWand'
  // CSV import window: its source tabs (lesson 33c)
  | 'Laptop' | 'GoogleDrive' | 'MicrosoftOnedrive' | 'Box' | 'Dropbox'
  // the import preview: number / checkbox / date field icons and "All Fields" (lesson 33c-2)
  | 'HashStraight' | 'CheckSquare' | 'CalendarBlank' | 'Multiselect'
  // the import preview's type menu (lesson 33c-3)
  | 'Phone' | 'RichText' | 'Clock' | 'CurrencyDollarSimple' | 'Percent' | 'ArrowRightList'
  // the record menu (right-click a cell, lesson 36)
    | 'ArrowDown' | 'Chat'
  // the Add-field popup: field agents and the rest of airtable.com's field types (lesson 40)
  | 'Buildings' | 'ImageGlobe' | 'Image' | 'LightbulbFilament' | 'AiAgent' | 'SquaresFour' | 'Formula' | 'Spiral'
  | 'Calculator' | 'Lookup' | 'CalendarBlankLightning' | 'UserLightning' | 'Autonumber' | 'Barcode' | 'Cursor'
  // checkbox styles and the single select form (lesson 42)
  | 'XBold' | 'HeartFill' | 'ThumbsUpFill' | 'FlagFill' | 'DotBold' | 'PlusCircle'
  // a header's column menu (lesson 44)
  | 'ArrowLeft' | 'ArrowLineLeft' | 'ClipboardText' | 'SortAscending' | 'SortDescending'
  // attachment cells + the attachment form's "Files" format (lesson 44b)
  | 'Paperclip' | 'CarouselElementFeature' | 'FileText'
  // lesson 19b: the account page's API notice
  | 'Warning'
  // lesson 51: the List toolbar's Set levels
  | 'LevelsForListFeature';

export function AppIcon({ name, size = 20, className = '' }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={`app-icon ${className}`.trim()} width={size} height={size} aria-hidden="true">
      <use href={`/app/icons.svg#${name}`} />
    </svg>
  );
}