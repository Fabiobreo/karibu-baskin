"use client";

import { useState } from "react";
import { Box, Divider, Stack, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import FamilyRestroomIcon from "@mui/icons-material/FamilyRestroom";
import { useTranslations } from "next-intl";
import RoleBadge from "@/components/common/RoleBadge";
import { useEntityLabels } from "@/hooks/useEntityLabels";
import type { EventResponses, ResponseRow } from "@/lib/eventResponses";
import {
  familiesByRole,
  isComing,
  playingRelatives,
  sectionsByRole,
} from "@/lib/eventResponsesView";
import { FONT_WEIGHT } from "@/lib/fontWeight";
import { RADIUS } from "@/lib/radius";

type View = "family" | "role";

interface EventResponsesListProps {
  options: EventResponses["options"];
  /** Le righe da mostrare, già filtrate. */
  rows: ResponseRow[];
  /** Tutte le righe, per i parenti che un filtro toglie dall'elenco. */
  allRows?: ResponseRow[];
}

/**
 * Elenco delle risposte a un evento, per famiglia o per ruolo. Lo stesso nella
 * pagina dell'evento (`EventResponsesPanel`) e in /admin/eventi
 * (`EventResponsesDialog`). Il ruolo sta in una colonna sua, così i nomi sono
 * allineati; si scrive solo chi non viene, perché "Ci sarò" su ogni riga
 * pesava più dei nomi.
 */
export default function EventResponsesList({
  options,
  rows,
  allRows = rows,
}: EventResponsesListProps) {
  const t = useTranslations("events.responses");
  const { roleLabel } = useEntityLabels();
  const [view, setView] = useState<View>("family");
  const optionLabel = new Map(options.map((o) => [o.id, o.label]));

  const answer = (r: ResponseRow, inView: View) => {
    const extras = r.optionIds.map((id) => optionLabel.get(id)).join(" · ");
    if (r.status === "MAYBE") return [t("statusMaybe"), extras].filter(Boolean).join(" · ");
    // Per ruolo lo dice già il titolo della sezione.
    if (isComing(r) || inView === "role") return extras;
    return extras ? t("onlyExtras", { extras }) : t("notComingOne");
  };

  const renderRow = (r: ResponseRow, inView: View) => {
    const relatives = inView === "role" && isComing(r) && r.kind !== "guest";
    const playing = relatives ? playingRelatives(r, allRows) : [];
    const text = answer(r, inView);
    return (
      <Box
        key={r.id}
        component="li"
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "36px minmax(0, 1fr)",
            sm: "36px minmax(0, 1fr) fit-content(40%)",
          },
          columnGap: 1,
          py: 1,
          alignItems: "start",
        }}
      >
        <Box>
          {r.sportRole != null && <RoleBadge role={r.sportRole} variant={r.sportRoleVariant} />}
        </Box>
        <Box sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
          <Typography
            variant="body1"
            fontWeight={FONT_WEIGHT.semibold}
            color={isComing(r) ? "text.primary" : "text.secondary"}
          >
            {r.name || t("unnamedGuest")}
          </Typography>
          {r.kind === "guest" && (
            <Typography variant="body2" color="text.secondary">
              {t("guestOf", { name: r.guestOf ?? "" })}
            </Typography>
          )}
          {playing.length > 0 && (
            <Box sx={{ display: "flex", gap: 0.75, mt: 0.25, color: "text.secondary" }}>
              <FamilyRestroomIcon fontSize="small" titleAccess={t("familyPlayers")} />
              <Box sx={{ display: "flex", flexWrap: "wrap", columnGap: 1.25, rowGap: 0.5 }}>
                {playing.map((o) => (
                  <Box
                    key={o.id}
                    component="span"
                    sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}
                  >
                    <RoleBadge role={o.sportRole!} variant={o.sportRoleVariant} />
                    <Typography variant="body2" component="span">
                      {o.name}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </Box>
          )}
          {r.possibleDuplicate && (
            <Typography variant="body2" color="text.secondary">
              {t("possibleDuplicate")}
            </Typography>
          )}
          {r.note && (
            <Typography variant="body2" sx={{ mt: 0.25 }}>
              {t("note", { note: r.note })}
            </Typography>
          )}
        </Box>
        {text && (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ gridColumn: { xs: 2, sm: 3 }, textAlign: { sm: "right" }, pt: { sm: 0.25 } }}
          >
            {text}
          </Typography>
        )}
      </Box>
    );
  };

  const listSx = { listStyle: "none", m: 0, p: 0 } as const;

  const renderSection = (key: string, title: string, list: ResponseRow[]) =>
    list.length > 0 && (
      <Box key={key}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <Typography component="h3" variant="overline" sx={{ color: "text.primary" }}>
            {title}
          </Typography>
          <Typography variant="body2" color="text.secondary" fontWeight={FONT_WEIGHT.semibold}>
            {list.length}
          </Typography>
          <Divider sx={{ flex: 1 }} />
        </Box>
        <Box component="ul" sx={listSx}>
          {list.map((r) => renderRow(r, "role"))}
        </Box>
      </Box>
    );

  const sections = sectionsByRole(rows);

  return (
    <Box>
      <ToggleButtonGroup
        exclusive
        fullWidth
        value={view}
        onChange={(_, next: View | null) => next && setView(next)}
        aria-label={t("viewLabel")}
        sx={{ mb: 2.5 }}
      >
        <ToggleButton value="family">{t("byFamily")}</ToggleButton>
        <ToggleButton value="role">{t("byRole")}</ToggleButton>
      </ToggleButtonGroup>

      {view === "family" ? (
        <Stack spacing={1.5}>
          {familiesByRole(rows).map((members) => (
            <Box
              key={members[0].family}
              component="ul"
              sx={{
                ...listSx,
                border: 1,
                borderColor: "divider",
                borderRadius: RADIUS.md,
                px: 1.5,
                py: 0.5,
              }}
            >
              {members.map((r) => renderRow(r, "family"))}
            </Box>
          ))}
        </Stack>
      ) : (
        <Stack spacing={2}>
          {sections.roles.map(({ role, rows: list }) =>
            renderSection(`role-${role}`, roleLabel(role), list)
          )}
          {renderSection("not-playing", t("notPlaying"), sections.notPlaying)}
          {renderSection("extras-only", t("statusExtrasOnly"), sections.extrasOnly)}
          {renderSection("not-coming", t("notComing"), sections.notComing)}
        </Stack>
      )}
    </Box>
  );
}
