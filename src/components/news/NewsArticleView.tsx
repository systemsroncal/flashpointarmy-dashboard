import { NewsShareBar } from "@/components/news/NewsShareBar";
import type { FptnNewsArticle } from "@/lib/news/fptn-news";
import { Alert, Box, Link as MuiLink, Paper, Typography } from "@mui/material";

function formatDate(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

export function NewsArticleView({
  article,
  staleMessage,
}: {
  article: FptnNewsArticle;
  staleMessage: string | null;
}) {
  const html = /<\/?[a-z][\s\S]*>/i.test(article.body);
  return (
    <Paper sx={{ p: { xs: 2, md: 3 }, bgcolor: "rgba(0,0,0,0.45)" }}>
      {staleMessage ? (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {staleMessage}
        </Alert>
      ) : null}
      {article.category ? (
        <Typography variant="overline" color="primary" sx={{ fontWeight: 700 }}>
          {article.category}
        </Typography>
      ) : null}
      <Typography variant="h4" sx={{ fontWeight: 800, mb: 1 }}>
        {article.title}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {[article.author, formatDate(article.publishedAt)].filter(Boolean).join(" · ")}
      </Typography>
      {article.imageUrl ? (
        <Box
          component="img"
          src={article.imageUrl}
          alt=""
          sx={{ width: "100%", maxHeight: 420, objectFit: "cover", borderRadius: 1, mb: 2 }}
        />
      ) : null}
      {html ? (
        <Box
          sx={{ "& img": { maxWidth: "100%" }, "& a": { color: "primary.main" } }}
          dangerouslySetInnerHTML={{ __html: article.body }}
        />
      ) : (
        <Typography sx={{ whiteSpace: "pre-wrap" }}>{article.body}</Typography>
      )}
      <MuiLink href={article.canonicalUrl} target="_blank" rel="noopener noreferrer" sx={{ display: "inline-block", mt: 2 }}>
        Leer en fptn.com
      </MuiLink>
      <NewsShareBar slug={article.slug} canonicalUrl={article.canonicalUrl} shareText={article.shareText} />
    </Paper>
  );
}
