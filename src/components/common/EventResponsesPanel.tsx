import { Box, Button, Paper, Typography } from "@mui/material";
import { useTranslations } from "next-intl";
import EventResponsesList from "@/components/common/EventResponsesList";
import RoleBadge from "@/components/common/RoleBadge";
import { ROLES } from "@/lib/constants";
import type { EventResponses } from "@/lib/eventResponses";
import { FONT_WEIGHT } from "@/lib/fontWeight";
import { RADIUS } from "@/lib/radius";

interface EventResponsesPanelProps {
  eventId: string;
  responses: EventResponses;
}

/**
 * Le risposte a un evento, nella pagina dell'evento, per la direzione e lo
 * staff: totali, conti degli extra, chi gioca per ruolo e l'elenco per famiglia
 * o per ruolo (`EventResponsesList`), più il CSV da scaricare.
 *
 * Il dirigente vedeva solo il contatore "N ci saranno": il dettaglio stava nel
 * pannello staff, dove ci arrivava a fatica (suggerimento del 15/10/2026).
 * Versione semplice, senza filtri: i filtri per extra e per chi gioca restano
 * in /admin/eventi (`EventResponsesDialog`). La pagina riceve i dati solo se
 * chi guarda può vederli (`canViewAdminPanel`).
 */
export default function EventResponsesPanel({ eventId, responses }: EventResponsesPanelProps) {
  const t = useTranslations("events.responses");
  const { totals, players } = responses;

  const summary = [
    t("totalGoing", { count: totals.GOING }),
    t("totalNotGoing", { count: totals.NOT_GOING }),
    // "Forse" non si sceglie più: resta solo se qualcuno l'ha dato prima.
    totals.MAYBE > 0 ? t("totalMaybe", { count: totals.MAYBE }) : null,
    totals.guests > 0 ? t("totalGuests", { count: totals.guests }) : null,
  ].filter(Boolean);

  return (
    <Paper
      component="section"
      aria-labelledby="event-responses-title"
      elevation={0}
      variant="outlined"
      sx={{ p: 3, borderRadius: RADIUS.lg }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 1,
        }}
      >
        <Typography
          id="event-responses-title"
          variant="h6"
          component="h2"
          fontWeight={FONT_WEIGHT.bold}
        >
          {t("title")}
        </Typography>
        <Button
          href={`/api/events/${eventId}/responses?format=csv`}
          variant="outlined"
          disabled={responses.rows.length === 0}
        >
          {t("csv")}
        </Button>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {t("whoSees")}
      </Typography>

      <Typography variant="body1" fontWeight={FONT_WEIGHT.semibold}>
        {summary.join(" · ")}
      </Typography>
      {responses.options.length > 0 && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {responses.options
            .map((o) => t("extraCount", { label: o.label, count: o.count }))
            .join(" · ")}
        </Typography>
      )}

      {/* Quanti giocano, per ruolo: serve a fare le squadre. */}
      {players.going > 0 && (
        <Box
          sx={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            columnGap: 2,
            rowGap: 1,
            mt: 1.5,
          }}
        >
          <Typography
            variant="body2"
            fontWeight={FONT_WEIGHT.semibold}
            sx={{ width: { xs: "100%", sm: "auto" } }}
          >
            {t("playing", { count: players.going })}
          </Typography>
          {ROLES.map((role) => (
            <Box key={role} sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
              <RoleBadge role={role} />
              <Typography variant="body2" fontWeight={FONT_WEIGHT.semibold}>
                {players.goingByRole[role] ?? 0}
              </Typography>
            </Box>
          ))}
        </Box>
      )}

      <Box sx={{ mt: 2.5 }}>
        {responses.rows.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            {t("none")}
          </Typography>
        ) : (
          <EventResponsesList options={responses.options} rows={responses.rows} />
        )}
      </Box>
    </Paper>
  );
}
