import {
  Banknote,
  Building2,
  Check,
  Compass,
  Droplets,
  Flame,
  Gavel,
  Home,
  KeyRound,
  Percent,
  Receipt,
  RotateCcw,
  Shield,
  Snowflake,
  TrainFront,
  Undo2,
  Zap,
} from 'lucide-react';
import {
  COLOUR_GROUPS,
  MISC_CARD_CATEGORIES,
  MISC_CARD_DEFS,
  MISC_CARD_TYPES,
  TILE_TYPES,
} from '@monopoly/shared';

const MISC_ICON_MAP = {
  KeyRound,
  Shield,
  Receipt,
  RotateCcw,
  Compass,
  Undo2,
  Home,
  Banknote,
  Percent,
  Flame,
  Snowflake,
  Gavel,
};

function getMiscTheme(cardType, category) {
  if (cardType === MISC_CARD_TYPES.GET_OUT_OF_JAIL_FREE) {
    return {
      headerBg: 'bg-gradient-to-b from-[#FF9233] to-[#EA580C]',
      iconWrap: 'bg-[#FFEDD5] text-[#EA580C]',
      catLabel: 'Classic',
    };
  }
  switch (category) {
    case MISC_CARD_CATEGORIES.DEFENSIVE:
      return {
        headerBg: 'bg-gradient-to-b from-[#34D399] to-[#059669]',
        iconWrap: 'bg-[#D1FAE5] text-[#047857]',
        catLabel: 'Defense',
      };
    case MISC_CARD_CATEGORIES.TACTICAL:
      return {
        headerBg: 'bg-gradient-to-b from-[#38BDF8] to-[#1D4ED8]',
        iconWrap: 'bg-[#DBEAFE] text-[#1D4ED8]',
        catLabel: 'Tactical',
      };
    case MISC_CARD_CATEGORIES.ECONOMIC:
      return {
        headerBg: 'bg-gradient-to-b from-[#FBBF24] to-[#B45309]',
        iconWrap: 'bg-[#FEF3C7] text-[#B45309]',
        catLabel: 'Economy',
      };
    case MISC_CARD_CATEGORIES.AGGRESSIVE:
    default:
      return {
        headerBg: 'bg-gradient-to-b from-[#FB7185] to-[#BE123C]',
        iconWrap: 'bg-[#FFE4E6] text-[#BE123C]',
        catLabel: 'Attack',
      };
  }
}

export function getCardHeaderColor(tile) {
  if (tile?.colourGroup && COLOUR_GROUPS[tile.colourGroup]) {
    return COLOUR_GROUPS[tile.colourGroup].hex;
  }
  if (tile?.type === TILE_TYPES.STATION) return '#1E3A8A';
  if (tile?.type === TILE_TYPES.UTILITY) return '#0F766E';
  return '#38568C';
}

export function SegmentedSwitch({ value, options, onChange }) {
  return (
    <div className="cr-well grid grid-cols-2 gap-1 rounded-2xl p-1">
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`rounded-xl py-1.5 font-game text-xs tracking-wide uppercase transition ${
              active
                ? 'border-2 border-[#261200] bg-gradient-to-b from-[#FFE259] to-[#F48C06] text-[#261200] shadow-[0_2px_0_#9E4B00]'
                : 'text-[#93C5FD] hover:bg-[#17346B]/60 hover:text-white'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function PropertyDeedCard({
  tile,
  propState,
  owner,
  isMine = false,
  isMyTurn = false,
  selectable = false,
  selected = false,
  disabled = false,
  dimmed = false,
  onSelect,
  onInspect,
  currentUserId,
  footerSlot = null,
}) {
  const headerHex = getCardHeaderColor(tile);
  const clickable = !disabled && (selectable || Boolean(onInspect));

  return (
    <div
      role={clickable ? 'button' : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={clickable ? (selectable ? onSelect : onInspect) : undefined}
      onKeyDown={
        clickable
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                if (selectable) onSelect?.();
                else onInspect?.();
              }
            }
          : undefined
      }
      className={`cr-parchment flex h-full min-w-0 flex-col justify-between overflow-hidden rounded-xl text-left transition ${
        dimmed
          ? 'cursor-not-allowed brightness-55 opacity-65 saturate-50'
          : disabled
            ? 'cursor-not-allowed opacity-70'
            : selectable
              ? selected
                ? 'cursor-pointer ring-[3px] ring-[#FFC82C] shadow-[0_0_14px_rgba(255,200,44,0.65)]'
                : 'cursor-pointer opacity-95 hover:opacity-100'
              : onInspect
                ? 'cursor-pointer hover:ring-2 hover:ring-[#FFE259]'
                : ''
      }`}
    >
      {/* Top Color Header */}
      <div>
        <div
          className="w-full border-b-2 border-[#0D1E40] px-2 py-1.5"
          style={{ backgroundColor: headerHex }}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-[8px] font-black tracking-wide text-white/90 uppercase">
              {tile.type === TILE_TYPES.SITE ? tile.colourGroup.replace('_', ' ') : tile.type}
            </span>
            {selectable && selected && (
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#FFE259] text-[#261200]">
                <Check className="h-2.5 w-2.5 stroke-[3]" />
              </span>
            )}
            {!selectable && owner && (
              <span className="inline-flex max-w-[65%] shrink-0 items-center gap-1 truncate rounded bg-[#07132B]/75 px-1 py-0.5 text-[7px] font-black text-[#FFE259] uppercase">
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: owner.colourHex || '#FFFFFF' }}
                />
                <span className="truncate">
                  {owner.userId === currentUserId ? 'YOU' : owner.name}
                </span>
              </span>
            )}
          </div>
          <div className="font-game cr-stroke-sm truncate text-[11px] leading-tight text-white uppercase">
            {tile.name}
          </div>
        </div>

        {/* Tall 2-Column Vertical Rent & Value Body */}
        <div className="space-y-1 px-2 py-2 text-[9px] leading-tight text-[#132342]">
          <div className="space-y-0.5 border-b border-[#D6CBAE] pb-1 font-extrabold">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[#475569]">Price</span>
              <span className="font-black whitespace-nowrap">${tile.price}</span>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[#475569]">Mortgage</span>
              <span className="font-black whitespace-nowrap">${tile.mortgageValue}</span>
            </div>
          </div>

          {(propState?.isMortgaged ||
            propState?.hasHotel ||
            (propState?.houses || 0) > 0 ||
            propState?.frozenByUserId != null ||
            (propState?.rentSurgeOwnerId != null &&
              propState.rentSurgeOwnerId === propState.ownerId)) && (
            <div className="flex flex-wrap justify-center gap-1 py-0.5">
              {propState?.frozenByUserId != null && (
                <span className="inline-flex items-center gap-0.5 rounded bg-[#0284C7] px-1.5 py-0.5 text-[7px] font-black text-white uppercase">
                  <Snowflake className="h-2.5 w-2.5" /> Frozen
                </span>
              )}
              {propState?.rentSurgeOwnerId != null &&
                propState.rentSurgeOwnerId === propState.ownerId && (
                  <span className="inline-flex items-center gap-0.5 rounded bg-[#EA580C] px-1.5 py-0.5 text-[7px] font-black text-white uppercase">
                    <Flame className="h-2.5 w-2.5" /> 2× Surge
                  </span>
                )}
              {propState?.isMortgaged ? (
                <span className="rounded bg-[#EA3333] px-1.5 py-0.5 text-[8px] font-black text-white uppercase">
                  Mortgaged
                </span>
              ) : propState?.hasHotel ? (
                <span className="inline-flex items-center gap-1 rounded bg-[#DC2626] px-1.5 py-0.5 text-[8px] font-black text-white uppercase">
                  <Building2 className="h-2.5 w-2.5" /> Hotel
                </span>
              ) : (propState?.houses || 0) > 0 ? (
                <div className="flex items-center gap-0.5">
                  {Array.from({ length: propState.houses }).map((_, idx) => (
                    <span
                      key={idx}
                      className="inline-flex h-3.5 w-3.5 items-center justify-center rounded bg-[#16A34A] text-white"
                    >
                      <Home className="h-2 w-2" />
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          )}

          {tile.type === TILE_TYPES.SITE && (
            <div className="space-y-0.5 font-bold">
              <div className="flex items-center justify-between gap-1">
                <span>No House</span>
                <span className="font-black whitespace-nowrap">${tile.rent[0]}</span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span>Color Set</span>
                <span className="font-black whitespace-nowrap">${tile.rent[0] * 2}</span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span>1 House</span>
                <span className="font-black whitespace-nowrap">${tile.rent[1]}</span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span>2 Houses</span>
                <span className="font-black whitespace-nowrap">${tile.rent[2]}</span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span>3 Houses</span>
                <span className="font-black whitespace-nowrap">${tile.rent[3]}</span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span>4 Houses</span>
                <span className="font-black whitespace-nowrap">${tile.rent[4]}</span>
              </div>
              <div className="flex items-center justify-between gap-1 border-t border-[#D6CBAE] pt-0.5 font-black text-[#B45309]">
                <span>Hotel</span>
                <span className="whitespace-nowrap">${tile.rent[5]}</span>
              </div>
              <div className="flex items-center justify-between gap-1 pt-0.5 text-[8px] font-extrabold text-[#475569]">
                <span>House Cost</span>
                <span className="whitespace-nowrap">${tile.houseCost}</span>
              </div>
            </div>
          )}

          {tile.type === TILE_TYPES.STATION && (
            <div className="space-y-1 font-bold">
              <div className="flex justify-center py-0.5">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#1E3A8A] text-[#FFE259]">
                  <TrainFront className="h-3.5 w-3.5" />
                </span>
              </div>
              {[1, 2, 3, 4].map((c) => (
                <div key={c} className="flex items-center justify-between gap-1">
                  <span>
                    {c} Railroad{c > 1 ? 's' : ''}
                  </span>
                  <span className="font-black whitespace-nowrap">${tile.rent[c - 1]}</span>
                </div>
              ))}
            </div>
          )}

          {tile.type === TILE_TYPES.UTILITY && (
            <div className="space-y-1 font-bold">
              <div className="flex justify-center py-0.5">
                <span
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-lg text-white ${
                    tile.id === 12 ? 'bg-[#CA8A04]' : 'bg-[#0284C7]'
                  }`}
                >
                  {tile.id === 12 ? <Zap className="h-3.5 w-3.5" /> : <Droplets className="h-3.5 w-3.5" />}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span>1 Utility</span>
                <span className="font-black whitespace-nowrap">4× Dice</span>
              </div>
              <div className="flex items-center justify-between gap-1">
                <span>2 Utilities</span>
                <span className="font-black whitespace-nowrap">10× Dice</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer Slot or Tap to Inspect Label */}
      {footerSlot ? (
        <div
          className="border-t border-[#D6CBAE] bg-[#EAE0C8] px-1.5 py-1"
          onClick={(e) => e.stopPropagation()}
        >
          {footerSlot}
        </div>
      ) : (
        !selectable &&
        onInspect && (
          <div className="border-t border-[#D6CBAE] bg-[#EAE0C8] px-2 py-1 text-center text-[8px] font-black tracking-wide text-[#0F2A5C] uppercase">
            {isMine && isMyTurn ? 'Manage →' : 'View →'}
          </div>
        )
      )}
    </div>
  );
}

export function MiscDeedCard({
  cardType = MISC_CARD_TYPES.GET_OUT_OF_JAIL_FREE,
  ownerLabel = null,
  selectable = false,
  selected = false,
  onSelect,
  onUse = null,
  useDisabled = false,
  useLabel = 'Use',
  useTitle = null,
  countLabel = null,
}) {
  const def = MISC_CARD_DEFS[cardType] || MISC_CARD_DEFS[MISC_CARD_TYPES.GET_OUT_OF_JAIL_FREE];
  const theme = getMiscTheme(cardType, def.category);
  const IconComp = MISC_ICON_MAP[def.iconKey] || KeyRound;
  const clickable = selectable && typeof onSelect === 'function';

  return (
    <div
      role={clickable ? 'button' : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={clickable ? onSelect : undefined}
      onKeyDown={
        clickable
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect();
              }
            }
          : undefined
      }
      className={`cr-parchment flex h-full min-w-0 flex-col justify-between overflow-hidden rounded-xl text-left transition ${
        selectable
          ? selected
            ? 'cursor-pointer ring-[3px] ring-[#FFC82C] shadow-[0_0_14px_rgba(255,200,44,0.65)]'
            : 'cursor-pointer opacity-95 hover:opacity-100'
          : ''
      }`}
    >
      <div>
        <div className={`border-b-2 border-[#0D1E40] px-2 py-1.5 ${theme.headerBg}`}>
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-[8px] font-black tracking-wider text-white/90 uppercase">
              {theme.catLabel}
            </span>
            {selectable && selected ? (
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#FFE259] text-[#261200]">
                <Check className="h-2.5 w-2.5 stroke-[3]" />
              </span>
            ) : ownerLabel ? (
              <span className="truncate rounded bg-[#07132B]/75 px-1 py-0.5 text-[7px] font-black text-[#FFE259] uppercase">
                {ownerLabel}
              </span>
            ) : null}
          </div>
          <div className="font-game cr-stroke-sm truncate text-[11px] leading-tight text-white uppercase">
            {def.name}
          </div>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center space-y-1.5 px-2 py-2.5 text-center text-[#132342]">
          <div className={`flex h-8 w-8 items-center justify-center rounded-xl ${theme.iconWrap}`}>
            <IconComp className="h-4 w-4" />
          </div>
          {countLabel && <div className="font-game text-sm text-[#0F2A5C]">{countLabel}</div>}
          <div className="text-[9px] font-bold leading-snug text-[#475569]">
            {def.shortDesc || def.description}
          </div>
        </div>
      </div>

      {typeof onUse === 'function' && !selectable && (
        <div
          className="border-t border-[#D6CBAE] bg-[#EAE0C8] px-1.5 py-1"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            disabled={useDisabled}
            onClick={onUse}
            title={useTitle || def.description}
            className="cr-btn-green w-full py-1 text-[9px]"
          >
            {useLabel}
          </button>
        </div>
      )}
    </div>
  );
}
