import { NewsArticleView } from "@/components/news/NewsArticleView";
import { loadNewsArticle } from "@/lib/news/fptn-news";
import { requireServerUser } from "@/lib/auth/server-session";
import { Alert, Box, Button } from "@mui/material";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function NewsArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  await requireServerUser();
  const { slug } = await params;
  const loaded = await loadNewsArticle(slug);

  return (
    <Box sx={{ maxWidth: 860, mx: "auto", p: { xs: 2, md: 3 } }}>
      <Button component={Link} href="/dashboard/news" size="small" sx={{ mb: 2 }}>
        Back to News
      </Button>
      {loaded.article ? (
        <NewsArticleView article={loaded.article} staleMessage={loaded.stale ? loaded.error : null} />
      ) : (
        <Alert severity="warning">{loaded.error || "News article not found."}</Alert>
      )}
    </Box>
  );
}
