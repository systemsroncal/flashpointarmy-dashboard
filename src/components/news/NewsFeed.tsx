"use client";

import { NewsShareBar } from "@/components/news/NewsShareBar";
import type { FptnNewsArticle, NewsListResult } from "@/lib/news/fptn-news";
import {
  Avatar,
  Box,
  Button,
  Dialog,
  DialogContent,
  InputBase,
  Menu,
  MenuItem,
  Typography,
} from "@mui/material";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import Link from "next/link";
import { useMemo, useState } from "react";

const newsTheme = createTheme({
  palette: {
    mode: "light",
    primary: { main: "#111111", contrastText: "#ffffff" },
    text: { primary: "#111111", secondary: "#4b5563" },
    background: { default: "#ffffff", paper: "#ffffff" },
  },
  typography: {
    fontFamily: "var(--font-barlow), system-ui, Helvetica, Arial, sans-serif",
  },
});

const CATEGORIES: { label: string; slug: string; menu: boolean }[] = [
  { label: "U.S.", slug: "us", menu: true },
  { label: "Politics", slug: "politics", menu: true },
  { label: "World", slug: "world", menu: true },
  { label: "Money", slug: "money", menu: false },
  { label: "Opinion", slug: "opinion", menu: false },
  { label: "Business", slug: "business", menu: false },
  { label: "Science", slug: "science", menu: false },
  { label: "Lifestyle", slug: "lifestyle", menu: true },
  { label: "Health", slug: "health", menu: true },
  { label: "Tech & AI", slug: "tech-ai", menu: true },
];

type Leader = {
  rank: number;
  userId: string;
  name: string;
  points: number;
  avatarUrl: string | null;
};

function formatViews(value: number): string {
  if (value >= 1000) {
    const compact = value / 1000;
    return `${compact >= 10 ? Math.round(compact) : compact.toFixed(1).replace(/\.0$/, "")}k`;
  }
  return String(value);
}

function formatCardDate(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function todayLabel(): string {
  return new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

function Coin({ size = 18 }: { size?: number }) {
  return (
    <Box
      component="img"
      src="/news/coin.png"
      alt=""
      sx={{ width: size, height: size, objectFit: "contain", display: "block" }}
    />
  );
}

function ShareEarnButton({
  green,
  onClick,
}: {
  green: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      onClick={onClick}
      sx={{
        bgcolor: green ? "#50ff1b" : "#ffebad",
        color: "#111",
        textTransform: "none",
        fontWeight: 400,
        fontSize: { xs: 13, md: 15 },
        borderRadius: "8px",
        px: 1.2,
        py: 0.35,
        minHeight: 30,
        gap: 0.8,
        whiteSpace: "nowrap",
        "&:hover": { bgcolor: green ? "#3ee012" : "#ffe28a" },
      }}
    >
      <Box component="img" src="/news/share.svg" alt="" sx={{ width: 13, height: 13, display: "block" }} />
      Share and earn 5
      <Coin size={18} />
    </Button>
  );
}

function Flame({ large = false }: { large?: boolean }) {
  const size = large ? 72 : 40;
  return (
    <Box
      component="img"
      src="/news/flame.png"
      alt=""
      sx={{ position: "absolute", top: large ? -16 : -10, left: large ? -12 : -8, width: size, height: size, zIndex: 1 }}
    />
  );
}

function Meta({ article, large = false }: { article: FptnNewsArticle; large?: boolean }) {
  const icon = large ? 18 : 15;
  const fontSize = large ? 16 : 13;
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1.4, color: "#929292", fontSize }}>
      {article.readingTimeMinutes != null ? (
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
          <Box component="img" src="/news/clock.svg" alt="" sx={{ width: icon, height: icon }} />
          <span>{article.readingTimeMinutes} min read</span>
        </Box>
      ) : null}
      {article.viewCount != null ? (
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
          <Box component="img" src="/news/views.svg" alt="" sx={{ width: icon, height: icon * 0.75 }} />
          <span>{formatViews(article.viewCount)}</span>
        </Box>
      ) : null}
    </Box>
  );
}

export function NewsFeed({
  initial,
  leaders,
  firstName,
  avatarUrl,
  points,
  goal,
  titleFontClass,
}: {
  initial: NewsListResult;
  leaders: Leader[];
  firstName: string;
  avatarUrl: string | null;
  points: number;
  goal: number;
  titleFontClass?: string;
}) {
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [list, setList] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [menu, setMenu] = useState<{ slug: string; anchor: HTMLElement } | null>(null);
  const [share, setShare] = useState<FptnNewsArticle | null>(null);

  const progress = Math.max(0, Math.min(100, (points / goal) * 100));
  const articles = list.articles;
  const featured = articles.find((item) => item.isSpotlight) ?? articles[0] ?? null;
  const rest = articles.filter((item) => item.slug !== featured?.slug);
  const side = rest.slice(0, 3);
  const grid = rest.slice(3);

  const headingDate = useMemo(() => todayLabel(), []);

  async function load(next: { page: number; category: string; q: string; append: boolean }) {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(next.page) });
      if (next.category) params.set("category", next.category);
      if (next.q) params.set("q", next.q);
      const response = await fetch(`/api/news?${params.toString()}`, { credentials: "include" });
      const data = (await response.json()) as NewsListResult;
      setList((current) =>
        next.append
          ? { ...data, articles: [...current.articles, ...data.articles] }
          : data
      );
    } finally {
      setLoading(false);
    }
  }

  function applyCategory(slug: string) {
    const next = category === slug ? "" : slug;
    setCategory(next);
    setMenu(null);
    void load({ page: 1, category: next, q: query, append: false });
  }

  return (
    <ThemeProvider theme={newsTheme}>
    <Box sx={{ bgcolor: "#f9fafb", color: "#111", mx: { xs: -1, md: -2 }, mt: { xs: -1, md: -2 }, px: { xs: 1.5, md: 3 }, py: 2.5 }}>
      <Box
        sx={{
          bgcolor: "#ffebad",
          borderRadius: "16px",
          px: { xs: 2, md: 2.5 },
          pt: 2,
          pb: 1.5,
          color: "#000",
          "& .MuiTypography-root": { color: "#000" },
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "89px minmax(0, 1fr) auto" },
          columnGap: 2,
          rowGap: 1.2,
          alignItems: "center",
        }}
      >
        <Avatar
          src={avatarUrl ?? undefined}
          alt=""
          sx={{ width: 89, height: 89, border: "1px solid #000", boxShadow: "0 1px 1px rgba(0,0,0,0.25)" }}
        >
          {firstName.slice(0, 1)}
        </Avatar>
        <Box>
          <Typography sx={{ fontWeight: 600, fontSize: { xs: 20, md: 24 }, color: "#000", lineHeight: 1.25 }}>
            Let’s help {firstName} get the news to more people.
          </Typography>
          <Typography sx={{ mt: 0.4, color: "#000", fontSize: { xs: 15, md: 18 } }}>
            Share up to 5 news stories a day and you could be one of our five lucky winners!
          </Typography>
        </Box>
        <Box sx={{ minWidth: { md: 190 }, textAlign: { md: "right" } }}>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: { md: "flex-end" }, gap: 1 }}>
            <Typography sx={{ fontWeight: 700, fontStyle: "italic", fontSize: 18, color: "#000" }}>🏆 IPAD AIR</Typography>
            <Box
              component="img"
              src="/news/ipad.png"
              alt=""
              sx={{ width: 56, height: 62, objectFit: "contain", objectPosition: "center" }}
            />
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: { md: "flex-end" }, gap: 0.5, mt: 0.2 }}>
            <Typography sx={{ fontSize: 16, color: "#000" }}>
              {points.toLocaleString("en-US")} / {goal.toLocaleString("en-US")}
            </Typography>
            <Coin size={20} />
          </Box>
        </Box>
        <Box sx={{ gridColumn: { md: "2 / 4" } }}>
          <Box sx={{ height: 16, bgcolor: "#6b7280", borderRadius: 99, overflow: "hidden" }}>
            <Box sx={{ width: `${progress}%`, height: "100%", background: "linear-gradient(90deg, #3d7700, #33ff00)" }} />
          </Box>
        </Box>
        <Box sx={{ gridColumn: { xs: "1", md: "2 / 4" }, display: "flex", alignItems: "center", gap: 0.7 }}>
          <Typography sx={{ fontStyle: "italic", fontWeight: 600, fontSize: { xs: 14, md: 16 }, color: "#000" }}>
            Each time you share one of the news items on your social media, you earn 5
          </Typography>
          <Coin size={20} />
        </Box>
      </Box>

      <Box sx={{ mt: 2.5, bgcolor: "#fff", color: "#111", borderRadius: "22px", px: { xs: 1.5, md: 3 }, py: 2 }}>
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", md: "row" },
            gap: 1.5,
            alignItems: { md: "center" },
            mb: 2,
            minWidth: 0,
          }}
        >
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 0.25,
              flex: 1,
              minWidth: 0,
              overflowX: "auto",
              overflowY: "hidden",
              flexWrap: "nowrap",
              WebkitOverflowScrolling: "touch",
              scrollbarWidth: "thin",
              pb: 0.5,
            }}
          >
            {CATEGORIES.map((item) => (
              <Button
                key={item.slug}
                onClick={(event) => {
                  if (item.menu) setMenu({ slug: item.slug, anchor: event.currentTarget });
                  else applyCategory(item.slug);
                }}
                sx={{
                  color: category === item.slug ? "#b80529" : "#111",
                  fontWeight: 900,
                  fontSize: 15,
                  textTransform: "none",
                  minWidth: 0,
                  px: 1.1,
                  flexShrink: 0,
                  whiteSpace: "nowrap",
                }}
              >
                {item.label}
                {item.menu ? " ▾" : ""}
              </Button>
            ))}
          </Box>
          <Box
            component="form"
            onSubmit={(event) => {
              event.preventDefault();
              setQuery(draft.trim());
              void load({ page: 1, category, q: draft.trim(), append: false });
            }}
            sx={{
              bgcolor: "#f9fafb",
              border: "1px solid #e5e7eb",
              borderRadius: 99,
              px: 2.5,
              height: 48,
              display: "flex",
              alignItems: "center",
              width: { xs: "100%", md: 280 },
              flexShrink: 0,
            }}
          >
            <InputBase
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Search..."
              sx={{ width: "100%", fontSize: 16, color: "#111", "& input::placeholder": { color: "#6b7280", opacity: 1 } }}
            />
          </Box>
        </Box>
        <Menu anchorEl={menu?.anchor ?? null} open={Boolean(menu)} onClose={() => setMenu(null)}>
          <MenuItem
            onClick={() => {
              if (menu) applyCategory(menu.slug);
            }}
          >
            {CATEGORIES.find((item) => item.slug === menu?.slug)?.label}
          </MenuItem>
        </Menu>

        <Typography sx={{ mb: 2, fontSize: 18, color: "#000" }}>{headingDate}</Typography>

        {list.error ? (
          <Typography sx={{ mb: 2, color: "#8a5a00" }}>
            {list.error}
            {list.stale ? " Showing the last list that loaded successfully." : ""}
          </Typography>
        ) : null}

        {!featured ? (
          <Typography sx={{ color: "#444" }}>No news is available yet.</Typography>
        ) : (
          <>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 1.45fr) 1px minmax(280px, 0.95fr)" },
                gap: 2.5,
                alignItems: "start",
              }}
            >
              <Box>
                <Box sx={{ position: "relative" }}>
                  {featured.isHot ? <Flame large /> : null}
                  <Box
                    component={Link}
                    href={`/news/${featured.slug}`}
                    sx={{ display: "block", borderRadius: "22px", overflow: "hidden", bgcolor: "#d9d9d9" }}
                  >
                    {featured.imageUrl ? (
                      <Box
                        component="img"
                        src={featured.imageUrl}
                        alt=""
                        sx={{ width: "100%", height: { xs: 220, md: 400 }, objectFit: "cover", display: "block" }}
                      />
                    ) : (
                      <Box sx={{ height: { xs: 180, md: 280 } }} />
                    )}
                  </Box>
                </Box>
                <Box sx={{ display: "flex", justifyContent: "space-between", gap: 2, mt: 1.5, flexWrap: "wrap" }}>
                  {featured.category ? (
                    <Typography sx={{ color: "#b80529", fontWeight: 500, fontSize: { xs: 18, md: 22 } }}>
                      {featured.category.toUpperCase()}
                    </Typography>
                  ) : (
                    <span />
                  )}
                  <Meta article={featured} large />
                </Box>
                <Typography
                  component={Link}
                  href={`/news/${featured.slug}`}
                  className={titleFontClass}
                  sx={{
                    display: "block",
                    mt: 0.5,
                    color: "#111",
                    fontWeight: 900,
                    fontSize: { xs: 28, md: 42 },
                    lineHeight: 1.15,
                    letterSpacing: "-0.4px",
                    textDecoration: "none",
                  }}
                >
                  {featured.title}
                </Typography>
                {featured.excerpt ? (
                  <Typography sx={{ mt: 1, color: "#111", fontSize: { xs: 16, md: 18 } }}>{featured.excerpt}</Typography>
                ) : null}
                <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1, mt: 1.5, flexWrap: "wrap" }}>
                  <Typography sx={{ color: "#b80529", fontSize: 16 }}>{formatCardDate(featured.publishedAt)}</Typography>
                  <ShareEarnButton green onClick={() => setShare(featured)} />
                </Box>
              </Box>

              <Box sx={{ display: { xs: "none", lg: "block" }, bgcolor: "#ccc", width: "1px", alignSelf: "stretch" }} />

              <Box>
                <Box
                  sx={{
                    background: "linear-gradient(180deg, #4c3600, #131422)",
                    borderRadius: "11px",
                    px: 1.5,
                    pt: 1.4,
                    pb: 1.2,
                    color: "#fff",
                    minHeight: { lg: 249 },
                  }}
                >
                  <Box
                    sx={{
                      border: "1px solid #eb8801",
                      borderRadius: "10px",
                      px: 1.2,
                      py: 0.6,
                      mb: 1,
                      background: "linear-gradient(90deg, #000, #493502)",
                      fontWeight: 800,
                      letterSpacing: 0.3,
                      fontSize: 14,
                      textAlign: "center",
                      color: "#fff",
                    }}
                  >
                    MEMBERS WITH THE MOST POINTS
                  </Box>
                  {leaders.length === 0 ? (
                    <Typography sx={{ px: 1, py: 1, color: "#f3e6c4", fontSize: 14 }}>No points yet.</Typography>
                  ) : (
                    leaders.map((leader, index) => (
                      <Box
                        key={leader.userId}
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          gap: 1,
                          py: 0.55,
                          px: 1,
                          mb: 0.4,
                          borderRadius: "10px",
                          border: index === 0 ? "1px solid #eb8801" : "1px solid transparent",
                          background: index === 0 ? "linear-gradient(90deg, #000, #493502)" : "transparent",
                        }}
                      >
                        <Typography sx={{ width: 16, fontWeight: 700, color: "#fff" }}>{leader.rank}</Typography>
                        <Avatar src={leader.avatarUrl ?? undefined} sx={{ width: 26, height: 26 }}>
                          {leader.name.slice(0, 1)}
                        </Avatar>
                        <Typography sx={{ flex: 1, fontSize: 15, color: "#fff" }} noWrap>
                          {leader.name}
                        </Typography>
                        <Typography sx={{ fontWeight: 500, fontSize: 15, color: "#fff" }}>{leader.points}</Typography>
                        <Coin size={16} />
                      </Box>
                    ))
                  )}
                </Box>

                <Box sx={{ mt: 2, display: "flex", flexDirection: "column", gap: 1.8 }}>
                  {side.map((article) => (
                    <Box key={article.slug} sx={{ display: "grid", gridTemplateColumns: "148px 1fr", gap: 1.2 }}>
                      <Box component={Link} href={`/news/${article.slug}`} sx={{ position: "relative", display: "block" }}>
                        {article.isHot ? <Flame /> : null}
                        {article.imageUrl ? (
                          <Box
                            component="img"
                            src={article.imageUrl}
                            alt=""
                            sx={{ width: 148, height: 96, objectFit: "cover", borderRadius: "10px", display: "block" }}
                          />
                        ) : (
                          <Box sx={{ width: 148, height: 96, bgcolor: "#eee", borderRadius: "10px" }} />
                        )}
                      </Box>
                      <Box>
                        {article.category ? (
                          <Typography sx={{ color: "#b80529", fontWeight: 700, fontSize: 12 }}>
                            {article.category.toUpperCase()}
                          </Typography>
                        ) : null}
                        <Typography
                          component={Link}
                          href={`/news/${article.slug}`}
                          className={titleFontClass}
                          sx={{
                            color: "#111",
                            fontWeight: 800,
                            fontSize: 16,
                            lineHeight: 1.25,
                            textDecoration: "none",
                            display: "block",
                          }}
                        >
                          {article.title}
                        </Typography>
                        <Box sx={{ mt: 0.7 }}>
                          <ShareEarnButton
                            green={article.isSpotlight || article.isHot}
                            onClick={() => setShare(article)}
                          />
                        </Box>
                      </Box>
                    </Box>
                  ))}
                </Box>
              </Box>
            </Box>

            <Box
              sx={{
                mt: 3,
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "1fr 1fr 1fr" },
                gap: 2.5,
              }}
            >
              {grid.map((article) => (
                <Box key={article.slug}>
                  <Box component={Link} href={`/news/${article.slug}`} sx={{ position: "relative", display: "block" }}>
                    {article.isHot ? <Flame /> : null}
                    {article.imageUrl ? (
                      <Box
                        component="img"
                        src={article.imageUrl}
                        alt=""
                        sx={{ width: "100%", height: 190, objectFit: "cover", borderRadius: "12px", display: "block" }}
                      />
                    ) : (
                      <Box sx={{ height: 190, bgcolor: "#eee", borderRadius: "12px" }} />
                    )}
                  </Box>
                  {article.category ? (
                    <Typography sx={{ color: "#b80529", fontWeight: 700, fontSize: 13, mt: 1 }}>
                      {article.category.toUpperCase()}
                    </Typography>
                  ) : null}
                  <Typography
                    component={Link}
                    href={`/news/${article.slug}`}
                    className={titleFontClass}
                    sx={{ color: "#111", fontWeight: 800, fontSize: 20, lineHeight: 1.2, textDecoration: "none", display: "block" }}
                  >
                    {article.title}
                  </Typography>
                  <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, mt: 0.6, alignItems: "center" }}>
                    <Meta article={article} />
                    <Typography sx={{ color: "#b80529", fontSize: 13 }}>{formatCardDate(article.publishedAt)}</Typography>
                  </Box>
                  <Box sx={{ mt: 1 }}>
                    <ShareEarnButton green={article.isSpotlight || article.isHot} onClick={() => setShare(article)} />
                  </Box>
                </Box>
              ))}
            </Box>

            {list.hasMore ? (
              <Box sx={{ display: "flex", justifyContent: "center", mt: 3 }}>
                <Button
                  disabled={loading}
                  onClick={() => void load({ page: list.page + 1, category, q: query, append: true })}
                  sx={{ textTransform: "none", fontWeight: 700, color: "#111" }}
                >
                  {loading ? "Loading..." : "Load more"}
                </Button>
              </Box>
            ) : null}
          </>
        )}
      </Box>

      <Dialog open={Boolean(share)} onClose={() => setShare(null)} fullWidth maxWidth="sm">
        <DialogContent>
          {share ? (
            <NewsShareBar slug={share.slug} canonicalUrl={share.canonicalUrl} shareText={share.shareText} />
          ) : null}
        </DialogContent>
      </Dialog>
    </Box>
    </ThemeProvider>
  );
}
