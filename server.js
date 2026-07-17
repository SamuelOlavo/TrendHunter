const express = require("express");
const cors = require("cors");
const { createClient } = require("@supabase/supabase-js");
const path = require("path");
const ws = require("ws");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Serve static files from public directory
app.use(express.static(path.join(__dirname, "public")));

// Configuração Supabase - usar variáveis de ambiente com fallback
const supabaseUrl =
  process.env.SUPABASE_URL || "https://nnejmusqyekdczfphyvn.supabase.co";
const supabaseKey =
  process.env.SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5uZWptdXNxeWVrZGN6ZnBoeXZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU2MDc5NDUsImV4cCI6MjA5MTE4Mzk0NX0.lTzzisBPD7RgGHx-xdo8fdo8Y5p1GKEHlHFu6-cE7L0";

// Validar variáveis de ambiente essenciais
if (!supabaseUrl || !supabaseKey) {
  console.error("❌ ERRO: Variáveis de ambiente do Supabase não configuradas!");
  console.error(
    "SUPABASE_URL:",
    supabaseUrl ? "✅ Configurada" : "❌ NÃO CONFIGURADA",
  );
  console.error(
    "SUPABASE_ANON_KEY:",
    supabaseKey ? "✅ Configurada" : "❌ NÃO CONFIGURADA",
  );
  console.error("Configure as variáveis no dashboard do Vercel:");
  console.error("1. Vá para Settings → Environment Variables");
  console.error("2. Adicione SUPABASE_URL e SUPABASE_ANON_KEY");
  console.error("3. Faça um novo deploy");
  process.exit(1);
}

let supabase;
try {
  supabase = createClient(supabaseUrl, supabaseKey, {
    db: { schema: "public" },
    global: {
      headers: { "X-Client-Info": "trend-hunter" },
    },
    // Correção aqui: passar o transport ws para o Realtime
    realtime: {
      transport: ws,
    },
  });
} catch (error) {
  console.error(
    "⚠️  AVISO: Não foi possível conectar ao Supabase. O servidor iniciará sem funcionalidades de banco de dados.",
  );
  console.error("Erro:", error.message);
  supabase = null;
}

// Função para executar SQL customizado - Simplificado via REST API
app.post("/api/sql", async (req, res) => {
  try {
    if (!supabase) {
      return res.status(503).json({
        error: "Serviço de banco de dados não disponível",
        message: "Supabase não está conectado",
      });
    }

    const { query } = req.body;

    console.log("Recebendo query SQL:", query);

    // Validação básica de segurança
    const forbiddenKeywords = [
      "DROP",
      "DELETE",
      "UPDATE",
      "INSERT",
      "CREATE",
      "ALTER",
      "TRUNCATE",
    ];

    const upperQuery = query.toUpperCase();
    for (const keyword of forbiddenKeywords) {
      if (upperQuery.includes(keyword)) {
        return res.status(403).json({
          error: "Operação não permitida",
          message: "Apenas consultas SELECT são permitidas",
        });
      }
    }

    // Para queries simples COUNT, usar REST API
    if (upperQuery.includes("COUNT(*)")) {
      try {
        const response = await fetch(
          `${supabaseUrl}/rest/v1/products_trend?select=count`,
          {
            headers: {
              apikey: supabaseKey,
              Authorization: `Bearer ${supabaseKey}`,
              Prefer: "count=exact",
            },
          },
        );

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const countHeader = response.headers.get("content-range") || "0-0/0";
        const total = countHeader.split("/")[1] || "0";

        res.json({ data: [{ total: parseInt(total) }] });
        return;
      } catch (error) {
        console.error("Erro COUNT:", error);
        // Fallback para busca completa
      }
    }

    // Para queries SELECT com WHERE, tentar parse simples
    if (upperQuery.includes("SELECT") && upperQuery.includes("FROM")) {
      try {
        let restQuery = "select=*";

        // Parse simples de WHERE conditions
        if (upperQuery.includes("WHERE")) {
          const whereMatch = query.match(
            /WHERE\s+(.+?)(?:\s+ORDER\s+BY|\s+LIMIT|$)/i,
          );
          if (whereMatch) {
            const whereClause = whereMatch[1].trim();

            // Parse de conditions simples
            const conditions = whereClause.split(/\s+AND\s+/i);
            conditions.forEach((condition) => {
              const match = condition.match(
                /(\w+)\s*(=|>=|<=|>|<)\s*['"]?([^'"]+)['"]?/i,
              );
              if (match) {
                const [, field, operator, value] = match;
                let restOperator = "eq";

                if (operator === ">=") restOperator = "gte";
                else if (operator === "<=") restOperator = "lte";
                else if (operator === ">") restOperator = "gt";
                else if (operator === "<") restOperator = "lt";

                restQuery += `&${field}=${restOperator}.${encodeURIComponent(value)}`;
              }
            });
          }
        }

        // Parse LIMIT
        const limitMatch = query.match(/LIMIT\s+(\d+)/i);
        if (limitMatch) {
          restQuery += `&limit=${limitMatch[1]}`;
        } else {
          restQuery += "&limit=100";
        }

        console.log("Query REST gerada:", restQuery);

        const response = await fetch(
          `${supabaseUrl}/rest/v1/products_trend?${restQuery}`,
          {
            headers: {
              apikey: supabaseKey,
              Authorization: `Bearer ${supabaseKey}`,
              Accept: "application/json",
            },
          },
        );

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const data = await response.json();
        res.json({ data });
        return;
      } catch (error) {
        console.error("Erro parse SQL:", error);
      }
    }

    // Fallback: retornar dados básicos
    const fallbackResponse = await fetch(
      `${supabaseUrl}/rest/v1/products_trend?select=*&limit=10`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Accept: "application/json",
        },
      },
    );

    if (fallbackResponse.ok) {
      const data = await fallbackResponse.json();
      res.json({
        data,
        warning: "Query complexa não suportada. Retornando dados básicos.",
      });
    } else {
      throw new Error("Falha ao executar query");
    }
  } catch (error) {
    console.error("Erro SQL:", error);
    res.status(500).json({
      error: "Erro interno do servidor",
      message: error.message,
    });
  }
});

// Endpoint para dados agregados - Simplificado via REST API
app.get("/api/analytics", async (req, res) => {
  try {
    if (!supabase) {
      return res.status(503).json({
        error: "Serviço de banco de dados não disponível",
        message: "Supabase não está conectado",
      });
    }

    const { platform, category, date_from, date_to, limit = 100 } = req.query;

    console.log("Buscando analytics com filtros:", {
      platform,
      category,
      date_from,
      date_to,
      limit,
    });

    // Construir query REST API
    let restQuery = `select=*`;
    let orderBy = `order=data.desc,ranking.asc`;

    if (platform) {
      restQuery += `&platform=eq.${encodeURIComponent(platform)}`;
    }

    if (category) {
      restQuery += `&category=eq.${encodeURIComponent(category)}`;
    }

    if (date_from) {
      restQuery += `&data=gte.${encodeURIComponent(date_from)}`;
    }

    if (date_to) {
      restQuery += `&data=lte.${encodeURIComponent(date_to)}`;
    }

    restQuery += `&limit=${limit}&${orderBy}`;

    console.log("Query REST:", restQuery);

    const response = await fetch(
      `${supabaseUrl}/rest/v1/products_trend?${restQuery}`,
      {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Accept: "application/json",
        },
      },
    );

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    console.log(`Analytics: ${data.length} produtos encontrados`);

    res.json({ data });
  } catch (error) {
    console.error("Erro Analytics:", error);
    res.status(500).json({ error: error.message });
  }
});

// Endpoint para estatísticas - Simplificado via REST API
app.get("/api/stats", async (req, res) => {
  try {
    if (!supabase) {
      return res.status(503).json({
        error: "Serviço de banco de dados não disponível",
        message: "Supabase não está conectado",
      });
    }

    console.log("Buscando estatísticas...");

    let allData = [];

    // Buscar dados de products_trend (Amazon, Mercado Livre, etc.)
    const { data: productsData, error: productsError } = await supabase
      .from("products_trend")
      .select("*");

    if (productsError) {
      console.error("Erro ao buscar products_trend:", productsError);
    } else {
      console.log(
        `Encontrados ${productsData.length} produtos em products_trend`,
      );
      allData = allData.concat(productsData);
    }

    // Buscar dados da Shopee
    const { data: shopeeData, error: shopeeError } = await supabase
      .from("shopee_trend")
      .select("*");

    if (shopeeError) {
      console.error("Erro ao buscar shopee_trend:", shopeeError);
    } else {
      console.log(`Encontrados ${shopeeData.length} produtos na Shopee`);
      // Converter dados da Shopee para formato compatível
      const shopeeFormatted = shopeeData.map((item) => ({
        id: item.id,
        platform: "Shopee",
        name: item.name,
        category: item.category,
        ranking: (item.sales || 0) * (item.rating_star || 0),
        price_current: item.price,
        image_url: item.image_url,
        url: item.url_product,
        scraped_at: item.scraped_at,
        data: item.data,
        sales: item.sales,
        rating_star: item.rating_star,
        commission: item.commission,
      }));
      allData = allData.concat(shopeeFormatted);
    }

    console.log(`Total de produtos: ${allData.length}`);

    // Calcular estatísticas localmente
    const platforms = [...new Set(allData.map((item) => item.platform))];
    const categories = [...new Set(allData.map((item) => item.category))];
    const avgPrice =
      allData.reduce(
        (sum, item) => sum + parseFloat(item.price_current || 0),
        0,
      ) / allData.length;

    // Distribuição por platform
    const platformDist = {};
    allData.forEach((item) => {
      platformDist[item.platform] = (platformDist[item.platform] || 0) + 1;
    });

    // Top categorias
    const categoryCounts = {};
    allData.forEach((item) => {
      categoryCounts[item.category] = (categoryCounts[item.category] || 0) + 1;
    });
    const topCategories = Object.entries(categoryCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10)
      .map(([category, count]) => ({ category, count }));

    // Estatísticas específicas da Shopee
    const shopeeStats = shopeeData
      ? {
          total_products: shopeeData.length,
          avg_rating:
            shopeeData.reduce((sum, item) => sum + (item.rating_star || 0), 0) /
            shopeeData.length,
          total_sales: shopeeData.reduce(
            (sum, item) => sum + (item.sales || 0),
            0,
          ),
          avg_commission:
            shopeeData.reduce((sum, item) => sum + (item.commission || 0), 0) /
            shopeeData.length,
        }
      : null;

    res.json({
      total_products: [{ count: allData.length }],
      avg_price: [{ avg: avgPrice }],
      platforms: platforms.map((p) => ({ platform: p })),
      categories: categories.map((c) => ({ category: c })),
      top_categories: topCategories,
      platform_distribution: Object.entries(platformDist).map(
        ([platform, count]) => ({ platform, count }),
      ),
      price_trends: allData.slice(0, 10).map((item) => ({
        data: item.data,
        avg_price: parseFloat(item.price_current || 0),
        platform: item.platform,
      })),
      shopee_stats: shopeeStats,
    });
  } catch (error) {
    console.error("Erro Stats:", error);
    res.status(500).json({ error: error.message });
  }
});

// Endpoint para categorias dinâmicas - Simplificado via REST API
app.get("/api/categories", async (req, res) => {
  try {
    if (!supabase) {
      return res.status(503).json({
        error: "Serviço de banco de dados não disponível",
        message: "Supabase não está conectado",
      });
    }

    const { platform } = req.query;

    console.log("Buscando categorias com filtro:", platform);

    let allCategories = [];

    if (!platform || platform === "all") {
      // Buscar categorias de products_trend
      const { data: productsData, error: productsError } = await supabase
        .from("products_trend")
        .select("category")
        .not("category", "is", null);

      if (productsError) {
        console.error(
          "Erro ao buscar categorias de products_trend:",
          productsError,
        );
      } else {
        allCategories = allCategories.concat(
          productsData.map((item) => item.category),
        );
      }

      // Buscar categorias da Shopee
      const { data: shopeeData, error: shopeeError } = await supabase
        .from("shopee_trend")
        .select("category")
        .not("category", "is", null);

      if (shopeeError) {
        console.error("Erro ao buscar categorias da Shopee:", shopeeError);
      } else {
        allCategories = allCategories.concat(
          shopeeData.map((item) => item.category),
        );
      }
    } else if (platform === "Shopee") {
      // Buscar apenas categorias da Shopee
      const { data, error } = await supabase
        .from("shopee_trend")
        .select("category")
        .not("category", "is", null);

      if (error) {
        console.error("Erro ao buscar categorias da Shopee:", error);
        return res.status(500).json({ error: error.message });
      }

      allCategories = data.map((item) => item.category);
    } else {
      // Buscar categorias de uma plataforma específica
      const { data, error } = await supabase
        .from("products_trend")
        .select("category")
        .eq("platform", platform)
        .not("category", "is", null);

      if (error) {
        console.error("Erro ao buscar categorias:", error);
        return res.status(500).json({ error: error.message });
      }

      allCategories = data.map((item) => item.category);
    }

    // Extrair categorias únicas e contar produtos
    const categoryCounts = {};
    allCategories.forEach((category) => {
      if (category) {
        categoryCounts[category] = (categoryCounts[category] || 0) + 1;
      }
    });

    const categories = Object.entries(categoryCounts)
      .map(([category, count]) => ({ category, product_count: count }))
      .sort((a, b) => b.product_count - a.product_count);

    console.log("Categorias encontradas:", categories.length);

    res.json({ categories });
  } catch (error) {
    console.error("Erro interno:", error);
    res.status(500).json({ error: error.message });
  }
});

// Endpoint para obter oportunidades de preço
app.get("/api/opportunities", async (req, res) => {
  try {
    if (!supabase) {
      return res.status(503).json({
        error: "Serviço de banco de dados não disponível",
        message: "Supabase não está conectado",
      });
    }

    console.log("Buscando oportunidades de preço...");

    const { data, error } = await supabase
      .from("vw_oportunidades_trend_new")
      .select("*")
      .order("porcentagem_queda", { ascending: false })
      .limit(20);

    if (error) {
      console.error("Erro ao buscar oportunidades:", error);
      return res.status(500).json({ error: error.message });
    }

    console.log("Oportunidades encontradas:", data?.length || 0);

    res.json({
      data: data || [],
      count: data?.length || 0,
    });
  } catch (error) {
    console.error("Erro interno ao buscar oportunidades:", error);
    res.status(500).json({ error: error.message });
  }
});

// Endpoint específico para dados da Shopee
app.get("/api/shopee", async (req, res) => {
  try {
    if (!supabase) {
      return res.status(503).json({
        error: "Serviço de banco de dados não disponível",
        message: "Supabase não está conectado",
      });
    }

    console.log("=== INÍCIO /api/shopee ===");

    const { category, limit = 50, min_sales = 10 } = req.query;

    console.log("Buscando dados da Shopee com filtros:", {
      category,
      limit,
      min_sales,
    });

    let query = supabase
      .from("shopee_trend")
      .select("*")
      .gte("sales", min_sales);

    if (category && category !== "all") {
      query = query.eq("category", category);
    }

    query = query.order("sales", { ascending: false }).limit(limit);

    const { data, error } = await query;

    if (error) {
      console.error("Erro ao buscar dados da Shopee:", error);
      return res.status(500).json({ error: error.message });
    }

    // Calcular score de ranking (sales * rating_star)
    const shopeeData = data
      .map((item) => ({
        ...item,
        ranking_score: (item.sales || 0) * (item.rating_star || 0),
        platform: "Shopee",
      }))
      .sort((a, b) => b.ranking_score - a.ranking_score);

    console.log("Dados da Shopee encontrados:", shopeeData.length);

    res.json({
      data: shopeeData,
      count: shopeeData.length,
      message: "Dados da Shopee com ranking baseado em sales × rating_star",
    });
  } catch (error) {
    console.error("Erro interno ao buscar dados da Shopee:", error);
    res.status(500).json({ error: error.message });
  }
});

// Endpoint para analytics da Shopee
app.get("/api/shopee-analytics", async (req, res) => {
  try {
    if (!supabase) {
      return res.status(503).json({
        error: "Serviço de banco de dados não disponível",
        message: "Supabase não está conectado",
      });
    }

    console.log("Buscando analytics da Shopee...");

    const { category, date_from, date_to } = req.query;

    let query = supabase.from("shopee_trend").select("*");

    if (category && category !== "all") {
      query = query.eq("category", category);
    }

    if (date_from) {
      query = query.gte("scraped_at", `${date_from}T00:00:00.000Z`);
    }

    if (date_to) {
      query = query.lte("scraped_at", `${date_to}T23:59:59.999Z`);
    }

    const { data, error } = await query;

    if (error) {
      console.error("Erro ao buscar analytics da Shopee:", error);
      return res.status(500).json({ error: error.message });
    }

    // Calcular estatísticas específicas da Shopee
    const totalProducts = data.length;
    const avgRating =
      data.reduce((sum, item) => sum + (item.rating_star || 0), 0) /
      totalProducts;
    const totalSales = data.reduce((sum, item) => sum + (item.sales || 0), 0);
    const avgPrice =
      data.reduce((sum, item) => sum + (item.price || 0), 0) / totalProducts;

    // Top categorias por vendas
    const categorySales = {};
    data.forEach((item) => {
      if (item.category) {
        categorySales[item.category] =
          (categorySales[item.category] || 0) + (item.sales || 0);
      }
    });

    const topCategoriesBySales = Object.entries(categorySales)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10)
      .map(([category, sales]) => ({ category, total_sales: sales }));

    // Top produtos por score
    const topProducts = data
      .map((item) => ({
        ...item,
        ranking_score: (item.sales || 0) * (item.rating_star || 0),
      }))
      .sort((a, b) => b.ranking_score - a.ranking_score)
      .slice(0, 20);

    res.json({
      data: data,
      stats: {
        total_products: totalProducts,
        avg_rating: avgRating.toFixed(2),
        total_sales: totalSales,
        avg_price: avgPrice.toFixed(2),
        top_categories_by_sales: topCategoriesBySales,
      },
      top_products: topProducts,
    });
  } catch (error) {
    console.error("Erro interno no analytics da Shopee:", error);
    res.status(500).json({ error: error.message });
  }
});

// Endpoint para categorias da Shopee
app.get("/api/shopee-categories", async (req, res) => {
  try {
    if (!supabase) {
      return res.status(503).json({
        error: "Serviço de banco de dados não disponível",
        message: "Supabase não está conectado",
      });
    }

    console.log("Buscando categorias da Shopee...");

    const { data, error } = await supabase
      .from("shopee_trend")
      .select("category")
      .not("category", "is", null);

    if (error) {
      console.error("Erro ao buscar categorias da Shopee:", error);
      return res.status(500).json({ error: error.message });
    }

    // Extrair categorias únicas e contar produtos
    const categoryCounts = {};
    data.forEach((item) => {
      if (item.category) {
        categoryCounts[item.category] =
          (categoryCounts[item.category] || 0) + 1;
      }
    });

    const categories = Object.entries(categoryCounts)
      .map(([category, count]) => ({ category, product_count: count }))
      .sort((a, b) => b.product_count - a.product_count);

    console.log("Categorias da Shopee encontradas:", categories.length);

    res.json({ categories });
  } catch (error) {
    console.error("Erro interno ao buscar categorias da Shopee:", error);
    res.status(500).json({ error: error.message });
  }
});

// Endpoint para analytics completo - usando SDK do Supabase OTIMIZADO
app.get("/api/analytics-full", async (req, res) => {
  try {
    if (!supabase) {
      return res.status(503).json({
        error: "Serviço de banco de dados não disponível",
        message: "Supabase não está conectado",
      });
    }

    console.log("=== INÍCIO /api/analytics-full ===");

    // Captura os parâmetros enviados pelo front-end
    const { platform, category, dateFrom, dateTo } = req.query;

    console.log("Buscando analytics completos com filtros:", {
      platform,
      category,
      dateFrom,
      dateTo,
    });

    // Formata os Timestamps ISO para o Supabase se as datas existirem
    const startTimestamp = dateFrom
      ? dateFrom.includes("T")
        ? dateFrom
        : `${dateFrom}T00:00:00.000Z`
      : null;
    const endTimestamp = dateTo
      ? dateTo.includes("T")
        ? dateTo
        : `${dateTo}T23:59:59.999Z`
      : null;

    let allData = [];

    // Se platform for "all" ou não especificado, buscar dados de todas as plataformas
    if (!platform || platform === "all") {
      console.log("Buscando dados filtrados de todas as plataformas...");

      // 1. Query para products_trend aplicando os filtros de data direto no banco
      let productsQuery = supabase.from("products_trend").select("*");
      if (startTimestamp)
        productsQuery = productsQuery.gte("scraped_at", startTimestamp);
      if (endTimestamp)
        productsQuery = productsQuery.lte("scraped_at", endTimestamp);

      const { data: productsData, error: productsError } = await productsQuery;

      if (productsError) {
        console.error("Erro ao buscar products_trend:", productsError);
      } else {
        allData = allData.concat(productsData || []);
      }

      // 2. Query para shopee_trend aplicando os filtros de data direto no banco
      let shopeeQuery = supabase.from("shopee_trend").select("*");
      if (startTimestamp)
        shopeeQuery = shopeeQuery.gte("scraped_at", startTimestamp);
      if (endTimestamp)
        shopeeQuery = shopeeQuery.lte("scraped_at", endTimestamp);

      const { data: shopeeData, error: shopeeError } = await shopeeQuery;

      if (shopeeError) {
        console.error("Erro ao buscar shopee_trend:", shopeeError);
      } else if (shopeeData) {
        // Converter dados da Shopee para formato compatível
        const shopeeFormatted = shopeeData.map((item) => ({
          id: item.id,
          platform: "Shopee",
          name: item.name,
          category: item.category,
          ranking: (item.sales || 0) * (item.rating_star || 0),
          price_current: item.price,
          image_url: item.image_url,
          url: item.url_product,
          scraped_at: item.scraped_at,
          data: item.data,
          sales: item.sales,
          rating_star: item.rating_star,
          commission: item.commission,
          ranking_score: (item.sales || 0) * (item.rating_star || 0),
        }));
        allData = allData.concat(shopeeFormatted);
      }
    } else if (platform === "Shopee") {
      // Buscar apenas dados da Shopee com data filtrada no banco
      let shopeeQuery = supabase.from("shopee_trend").select("*");
      if (startTimestamp)
        shopeeQuery = shopeeQuery.gte("scraped_at", startTimestamp);
      if (endTimestamp)
        shopeeQuery = shopeeQuery.lte("scraped_at", endTimestamp);

      const { data: shopeeData, error: shopeeError } = await shopeeQuery;

      if (shopeeError) {
        console.error("Erro ao buscar shopee_trend:", shopeeError);
        return res.status(500).json({ error: shopeeError.message });
      }

      allData = (shopeeData || []).map((item) => ({
        id: item.id,
        platform: "Shopee",
        name: item.name,
        category: item.category,
        ranking: (item.sales || 0) * (item.rating_star || 0),
        price_current: item.price,
        image_url: item.image_url,
        url: item.url_product,
        scraped_at: item.scraped_at,
        data: item.data,
        sales: item.sales,
        rating_star: item.rating_star,
        commission: item.commission,
        ranking_score: (item.sales || 0) * (item.rating_star || 0),
      }));
    } else {
      // Buscar apenas de uma plataforma específica com data filtrada no banco
      let query = supabase
        .from("products_trend")
        .select("*")
        .eq("platform", platform);
      if (startTimestamp) query = query.gte("scraped_at", startTimestamp);
      if (endTimestamp) query = query.lte("scraped_at", endTimestamp);

      const { data, error } = await query;

      if (error) {
        console.error("Erro ao buscar dados da plataforma:", error);
        return res.status(500).json({ error: error.message });
      }

      allData = data || [];
    }

    // Aplicar filtros de categoria em memória
    if (category && category !== "all") {
      if (category === "top10") {
        const categoryCounts = {};
        allData.forEach((item) => {
          if (item.category) {
            categoryCounts[item.category] =
              (categoryCounts[item.category] || 0) + 1;
          }
        });

        const topCategories = Object.entries(categoryCounts)
          .sort(([, a], [, b]) => b - a)
          .slice(0, 10)
          .map(([cat]) => cat);

        allData = allData.filter((item) =>
          topCategories.includes(item.category),
        );
      } else {
        allData = allData.filter((item) => item.category === category);
      }
    }

    console.log(
      "Dados finais após filtros aplicados no banco:",
      allData.length,
      "produtos",
    );

    const response = {
      data: allData,
      count: allData.length,
      total: allData.length,
    };

    console.log("=== FIM /api/analytics-full ===");
    res.json(response);
  } catch (error) {
    console.error("Erro interno ao buscar analytics completos:", error);
    res.status(500).json({ error: error.message });
  }
});

// Health check
app.get("/health", (req, res) => {
  res.json({
    status: "OK",
    timestamp: new Date().toISOString(),
    version: "1.0.0",
  });
});

// Test permissions endpoint
app.get("/api/test-permissions", async (req, res) => {
  try {
    if (!supabase) {
      return res.status(503).json({
        error: "Serviço de banco de dados não disponível",
        message: "Supabase não está conectado",
      });
    }

    console.log("=== TESTE DE PERMISSÕES ===");

    // Testar acesso à tabela products_trend
    console.log("1. Testando SELECT básico em products_trend...");
    const { data: basicData, error: basicError } = await supabase
      .from("products_trend")
      .select("*", { count: "exact", head: true });

    if (basicError) {
      console.error("Erro no SELECT básico:", basicError);
      return res.status(500).json({
        error: "Erro no SELECT básico",
        details: basicError,
        message: "Sem permissão para ler a tabela products_trend",
      });
    }

    console.log("✅ SELECT básico funcionou:", basicData);

    // Testar acesso à view vw_oportunidades_trend
    console.log("2. Testando SELECT em vw_oportunidades_trend...");
    const { data: viewData, error: viewError } = await supabase
      .from("vw_oportunidades_trend")
      .select("*", { count: "exact", head: true });

    if (viewError) {
      console.error("Erro na view:", viewError);
      return res.status(500).json({
        error: "Erro na view",
        details: viewError,
        message: "Sem permissão para ler a view vw_oportunidades_trend",
      });
    }

    console.log("✅ SELECT na view funcionou:", viewData);

    // Testar com dados reais
    console.log("3. Testando busca de dados reais...");
    const { data: realData, error: realError } = await supabase
      .from("products_trend")
      .select("id, data, platform, scraped_at")
      .limit(3);

    // Teste adicional: verificar se tabela existe com estrutura correta
    console.log("4. Verificando estrutura da tabela...");
    const { data: structureData, error: structureError } = await supabase
      .from("products_trend")
      .select("*")
      .limit(1);

    if (realError) {
      console.error("Erro nos dados reais:", realError);
      return res.status(500).json({
        error: "Erro nos dados reais",
        details: realError,
      });
    }

    console.log("✅ Dados reais:", realData);

    if (structureError) {
      console.error("Erro na estrutura:", structureError);
      return res.status(500).json({
        error: "Erro na estrutura da tabela",
        details: structureError,
      });
    }

    console.log("✅ Estrutura da tabela:", structureData);

    res.json({
      status: "OK",
      permissions: {
        products_trend: "✅ Acesso permitido",
        vw_oportunidades_trend: "✅ Acesso permitido",
      },
      counts: {
        products_trend_count: basicData,
        vw_oportunidades_trend_count: viewData,
      },
      sample_data: realData,
      table_structure: structureData,
      message: "Todas as permissões estão funcionando",
    });
  } catch (error) {
    console.error("Erro no teste de permissões:", error);
    res.status(500).json({
      error: "Erro interno",
      details: error.message,
    });
  }
});

// Endpoint para dados da página trending (alimentado por JSON do n8n)
app.get("/api/trending", async (req, res) => {
  try {
    const fs = require("fs");
    const path = require("path");

    // Caminho para o JSON gerado pelo n8n
    const jsonPath = path.join(__dirname, "src", "trending_data.json");

    // Verificar se o arquivo existe
    if (!fs.existsSync(jsonPath)) {
      // Se não existir, retornar dados de exemplo
      return res.json({
        top_frequency: [],
        price_drops: [],
        emerging: [],
        last_updated: null,
        message: "Dados ainda não gerados pelo n8n",
      });
    }

    // Ler o JSON
    const rawData = fs.readFileSync(jsonPath, "utf8");
    const data = JSON.parse(rawData);

    res.json(data);
  } catch (error) {
    console.error("Erro ao ler trending data:", error);
    res.status(500).json({ error: error.message });
  }
});

// Endpoint para top 3 produtos do dia
app.get("/api/top-products", async (req, res) => {
  try {
    if (!supabase) {
      return res.status(503).json({
        error: "Serviço de banco de dados não disponível",
        message: "Supabase não está conectado",
      });
    }

    console.log("Buscando top produtos das 3 plataformas...");

    let allData = [];

    // Buscar dados de products_trend (Mercado Livre e Amazon) - aumentar limite
    const { data: productsData, error: productsError } = await supabase
      .from("products_trend")
      .select("*")
      .order("scraped_at", { ascending: false })
      .limit(200);

    if (!productsError && productsData) {
      console.log(
        `Encontrados ${productsData.length} produtos em products_trend`,
      );

      // Logar plataformas disponíveis em detalhes
      const platforms = [...new Set(productsData.map((p) => p.platform))];
      console.log("Plataformas em products_trend:", platforms);

      // Contar produtos por plataforma
      platforms.forEach((platform) => {
        const count = productsData.filter(
          (p) => p.platform === platform,
        ).length;
        console.log(`  ${platform}: ${count} produtos`);
      });

      allData = allData.concat(productsData);
    } else {
      console.error("Erro ao buscar products_trend:", productsError);
    }

    // Buscar dados da Shopee - aumentar limite
    const { data: shopeeData, error: shopeeError } = await supabase
      .from("shopee_trend")
      .select("*")
      .order("scraped_at", { ascending: false })
      .limit(200);

    if (!shopeeError && shopeeData) {
      console.log(`Encontrados ${shopeeData.length} produtos em shopee_trend`);

      const shopeeFormatted = shopeeData.map((item) => ({
        id: item.id,
        platform: "Shopee",
        name: item.name,
        category: item.category,
        ranking: (item.sales || 0) * (item.rating_star || 0),
        price_current: item.price,
        image_url: item.image_url,
        url: item.url_product,
        scraped_at: item.scraped_at,
        data: item.data,
        sales: item.sales,
        rating_star: item.rating_star,
        commission: item.commission,
      }));
      allData = allData.concat(shopeeFormatted);
    } else {
      console.error("Erro ao buscar shopee_trend:", shopeeError);
    }

    console.log(`Total de produtos combinados: ${allData.length}`);

    // Logar plataformas finais
    const finalPlatforms = [...new Set(allData.map((p) => p.platform))];
    console.log("Plataformas finais disponíveis:", finalPlatforms);

    // Separar por plataforma para garantir representação
    const mlProducts = allData.filter(
      (p) => p.platform && p.platform.toLowerCase().includes("mercado"),
    );
    const amazonProducts = allData.filter(
      (p) => p.platform && p.platform.toLowerCase().includes("amazon"),
    );
    const shopeeProducts = allData.filter((p) => p.platform === "Shopee");

    console.log(
      `Produtos por plataforma - ML: ${mlProducts.length}, Amazon: ${amazonProducts.length}, Shopee: ${shopeeProducts.length}`,
    );

    // Ordenar cada lista por ranking (menor ranking = melhor)
    mlProducts.sort((a, b) => (a.ranking || 999) - (b.ranking || 999));
    amazonProducts.sort((a, b) => (a.ranking || 999) - (b.ranking || 999));
    shopeeProducts.sort((a, b) => (a.ranking || 999) - (b.ranking || 999));

    // Pegar o melhor de cada plataforma (se disponível)
    const topProducts = [];
    const usedIds = new Set();

    if (mlProducts.length > 0) {
      topProducts.push(mlProducts[0]);
      usedIds.add(mlProducts[0].id);
    }
    if (amazonProducts.length > 0) {
      topProducts.push(amazonProducts[0]);
      usedIds.add(amazonProducts[0].id);
    }
    if (shopeeProducts.length > 0) {
      topProducts.push(shopeeProducts[0]);
      usedIds.add(shopeeProducts[0].id);
    }

    // Se não tiver 3 produtos, completar com os melhores ranking geral
    if (topProducts.length < 3) {
      const remainingProducts = allData
        .filter((p) => !usedIds.has(p.id))
        .sort((a, b) => (a.ranking || 999) - (b.ranking || 999))
        .slice(0, 3 - topProducts.length);

      topProducts.push(...remainingProducts);
    }

    // Ordenar final por ranking
    topProducts.sort((a, b) => (a.ranking || 999) - (b.ranking || 999));

    console.log("Top produtos finais:");
    topProducts.forEach((p, i) => {
      console.log(
        `  ${i + 1}. ${p.platform} - ${p.name} - Ranking: ${p.ranking}`,
      );
    });

    res.json({
      data: topProducts,
      count: topProducts.length,
    });
  } catch (error) {
    console.error("Erro ao buscar top produtos:", error);
    res.status(500).json({ error: error.message });
  }
});

// Endpoint para tracking de cliques e redirecionamento
app.get("/go/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!supabase) {
      console.error("Supabase não conectado, redirecionando sem tracking");
      return res
        .status(503)
        .json({ error: "Serviço de tracking não disponível" });
    }

    // Buscar informações do produto no banco de dados
    let productData = null;

    // Tentar buscar em products_trend
    const { data: product } = await supabase
      .from("products_trend")
      .select("*")
      .eq("id", id)
      .single();

    if (product) {
      productData = product;
    } else {
      // Tentar buscar em shopee_trend
      const { data: shopeeProduct } = await supabase
        .from("shopee_trend")
        .select("*")
        .eq("id", id)
        .single();

      if (shopeeProduct) {
        productData = {
          ...shopeeProduct,
          url: shopeeProduct.url_product,
          platform: "Shopee",
        };
      }
    }

    if (!productData) {
      return res.status(404).json({ error: "Produto não encontrado" });
    }

    // Registrar o clique
    const clickData = {
      product_id: id,
      product_name: productData.name,
      platform: productData.platform,
      category: productData.category,
      url: productData.url || productData.url_product,
      referrer: req.headers.referer || null,
      user_agent: req.headers["user-agent"] || null,
      ip_address: req.ip || req.connection.remoteAddress,
    };

    await supabase.from("click_tracking").insert(clickData);

    console.log(`Clique registrado: ${id} - ${productData.name}`);

    // Redirecionar para o marketplace
    const targetUrl = productData.url || productData.url_product;
    res.redirect(targetUrl);
  } catch (error) {
    console.error("Erro no tracking de clique:", error);
    res.status(500).json({ error: "Erro ao processar clique" });
  }
});

// Endpoint para tracking de cliques em oportunidades (com URL codificada)
app.get("/go-opportunity/:encodedUrl", async (req, res) => {
  try {
    const { encodedUrl } = req.params;

    if (!supabase) {
      console.error("Supabase não conectado, redirecionando sem tracking");
      return res.redirect(decodeURIComponent(encodedUrl));
    }

    // Decodificar a URL
    const targetUrl = decodeURIComponent(encodedUrl);

    // Extrair informações básicas da URL para tracking
    const clickData = {
      product_id: null, // Oportunidades não têm ID
      product_name: "Oportunidade de Preço",
      platform: "Multi-Source",
      category: "Oportunidade",
      url: targetUrl,
      referrer: req.headers.referer || null,
      user_agent: req.headers["user-agent"] || null,
      ip_address: req.ip || req.connection.remoteAddress,
    };

    await supabase.from("click_tracking").insert(clickData);

    console.log(`Clique em oportunidade registrado: ${targetUrl}`);

    // Redirecionar para a URL do produto
    res.redirect(targetUrl);
  } catch (error) {
    console.error("Erro no tracking de oportunidade:", error);
    // Em caso de erro, ainda redireciona para a URL
    res.redirect(decodeURIComponent(req.params.encodedUrl));
  }
});

// Endpoint para estatísticas de cliques (analytics)
app.get("/api/click-stats", async (req, res) => {
  try {
    if (!supabase) {
      return res.status(503).json({
        error: "Serviço de banco de dados não disponível",
        message: "Supabase não está conectado",
      });
    }

    const { data, error } = await supabase
      .from("vw_click_stats")
      .select("*")
      .order("total_clicks", { ascending: false })
      .limit(50);

    if (error) {
      console.error("Erro ao buscar estatísticas de cliques:", error);
      return res.status(500).json({ error: error.message });
    }

    res.json({ data, count: data?.length || 0 });
  } catch (error) {
    console.error("Erro interno ao buscar estatísticas de cliques:", error);
    res.status(500).json({ error: error.message });
  }
});

// --- NOVOS ENDPOINTS: Watchlist, WhatsApp, Comparação, Leads ---

// POST /api/subscribe — salvar lead no Supabase
app.post("/api/subscribe", async (req, res) => {
  try {
    const { email, nome, origem } = req.body;
    if (!email) return res.status(400).json({ error: "Email é obrigatório" });
    const { data, error } = await supabase
      .from("leads")
      .upsert({ email, nome: nome || null, origem: origem || "landing" }, { onConflict: "email" })
      .select();
    if (error) throw error;
    res.json({ data, message: "Inscrição realizada com sucesso!" });
  } catch (error) {
    console.error("Erro subscribe:", error);
    res.status(500).json({ error: error.message });
  }
});

// POST /api/watchlist — adicionar produto à watchlist
app.post("/api/watchlist", async (req, res) => {
  try {
    if (!supabase) return res.status(503).json({ error: "Banco não disponível" });
    const { user_email, product_id, product_name, platform, category, price_current } = req.body;
    if (!user_email || !product_id) return res.status(400).json({ error: "Email e product_id obrigatórios" });
    const { data, error } = await supabase
      .from("watchlist")
      .upsert(
        { user_email, product_id, product_name, platform, category, price_when_added: price_current },
        { onConflict: "user_email,product_id" }
      )
      .select();
    if (error) throw error;
    res.json({ data, message: "Produto adicionado à watchlist" });
  } catch (error) {
    console.error("Erro watchlist add:", error);
    res.status(500).json({ error: error.message });
  }
});

// GET /api/watchlist?email=X — listar watchlist do usuário
app.get("/api/watchlist", async (req, res) => {
  try {
    if (!supabase) return res.status(503).json({ error: "Banco não disponível" });
    const { email } = req.query;
    if (!email) return res.status(400).json({ error: "Email é obrigatório" });
    const { data, error } = await supabase
      .from("watchlist")
      .select("*")
      .eq("user_email", email)
      .order("created_at", { ascending: false });
    if (error) throw error;
    res.json({ data: data || [] });
  } catch (error) {
    console.error("Erro watchlist get:", error);
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/watchlist/:id — remover da watchlist
app.delete("/api/watchlist/:id", async (req, res) => {
  try {
    if (!supabase) return res.status(503).json({ error: "Banco não disponível" });
    const { id } = req.params;
    const { error } = await supabase.from("watchlist").delete().eq("id", id);
    if (error) throw error;
    res.json({ message: "Removido da watchlist" });
  } catch (error) {
    console.error("Erro watchlist delete:", error);
    res.status(500).json({ error: error.message });
  }
});

// GET /api/watchlist/alerts?email=X — verificar alertas de preço na watchlist
app.get("/api/watchlist/alerts", async (req, res) => {
  try {
    if (!supabase) return res.status(503).json({ error: "Banco não disponível" });
    const { email } = req.query;
    if (!email) return res.status(400).json({ error: "Email é obrigatório" });
    const { data: watchlist, error: wError } = await supabase
      .from("watchlist")
      .select("*")
      .eq("user_email", email);
    if (wError) throw wError;
    const alerts = [];
    for (const item of watchlist || []) {
      const { data: prod } = await supabase
        .from("products_trend")
        .select("price_current, name, scraped_at")
        .eq("id", item.product_id)
        .order("scraped_at", { ascending: false })
        .limit(1);
      if (prod && prod.length > 0) {
        const current = parseFloat(prod[0].price_current);
        const original = parseFloat(item.price_when_added);
        if (current < original) {
          alerts.push({ ...item, current_price: current, drop_pct: ((original - current) / original * 100).toFixed(1), savings: (original - current).toFixed(2) });
        }
      }
      const { data: shop } = await supabase
        .from("shopee_trend")
        .select("price, scraped_at")
        .eq("id", item.product_id)
        .order("scraped_at", { ascending: false })
        .limit(1);
      if (shop && shop.length > 0 && !prod?.length) {
        const current = parseFloat(shop[0].price);
        const original = parseFloat(item.price_when_added);
        if (current < original) {
          alerts.push({ ...item, current_price: current, drop_pct: ((original - current) / original * 100).toFixed(1), savings: (original - current).toFixed(2) });
        }
      }
    }
    res.json({ data: alerts, count: alerts.length });
  } catch (error) {
    console.error("Erro watchlist alerts:", error);
    res.status(500).json({ error: error.message });
  }
});

// GET /api/proxy-image — proxy para buscar imagem cross-origin (CORS bypass)
app.get("/api/proxy-image", async (req, res) => {
  try {
    const { url } = req.query;
    if (!url) return res.status(400).json({ error: "Parâmetro 'url' é obrigatório" });
    const parsedUrl = new URL(url);
    const headers = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      "Accept": "image/webp,image/apng,image/*,*/*;q=0.8",
      "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
    };
    if (parsedUrl.hostname.includes("amazon")) {
      headers["Referer"] = "https://www.amazon.com.br/";
    } else if (parsedUrl.hostname.includes("shopee")) {
      headers["Referer"] = "https://shopee.com.br/";
    } else {
      headers["Referer"] = `${parsedUrl.protocol}//${parsedUrl.hostname}/`;
    }
    const response = await fetch(url, { headers });
    if (!response.ok) return res.status(response.status).json({ error: "Erro ao buscar imagem" });
    const contentType = response.headers.get("content-type") || "image/jpeg";
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=86400");
    const buffer = await response.arrayBuffer();
    res.send(Buffer.from(buffer));
  } catch (error) {
    console.error("Erro proxy-image:", error);
    res.status(500).json({ error: "Erro ao proxy imagem" });
  }
});

// GET /api/whatsapp-template/:id — gerar texto formatado para WhatsApp
app.get("/api/whatsapp-template/:id", async (req, res) => {
  try {
    const { id } = req.params;
    let product = null;
    const { data: prod } = await supabase.from("products_trend").select("*").eq("id", id).single();
    if (prod) product = prod;
    else {
      const { data: shop } = await supabase.from("shopee_trend").select("*").eq("id", id).single();
      if (shop) product = { ...shop, price_current: shop.price, platform: "Shopee" };
    }
    if (!product) return res.status(404).json({ error: "Produto não encontrado" });
    const name = product.name || "Produto";
    const platform = product.platform || "Marketplace";
    const price = parseFloat(product.price_current || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
    const url = product.url || product.url_product || `/go/${id}`;
    const image_url = product.image_url || null;
    const lines = [
      `🔥 *OFERTA IMPERDÍVEL!*`,
      ``,
      `📦 ${name}`,
      `🏪 ${platform}`,
      `💰 R$ ${price}`,
      ...(product.price_old ? [`📉 De R$ ${parseFloat(product.price_old).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`] : []),
      ...(product.porcentagem_queda ? [`📉 Desconto de ${Math.abs(parseFloat(product.porcentagem_queda)).toFixed(1)}%`] : []),
      ``,
      `👇 Link: ${url}`,
    ];
    lines.push(``, `📱 Grupo de promoções: [link_do_grupo]`);
    const template = lines.join("\n");
    res.json({ template, image_url, product: { name, platform, price, url, image_url } });
  } catch (error) {
    console.error("Erro whatsapp template:", error);
    res.status(500).json({ error: error.message });
  }
});

// GET /api/daily-content — pacote de conteúdo do dia para WhatsApp
app.get("/api/daily-content", async (req, res) => {
  try {
    const date = new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
    const blocks = [];
    blocks.push(`🔥 *PROMOÇÕES DO DIA — ${date}* 🔥\n`);

    if (supabase) {
      const { data: opps } = await supabase.from("vw_oportunidades_trend_new").select("*").order("porcentagem_queda", { ascending: false }).limit(5);
      if (opps?.length) {
        blocks.push(`💰 *QUEDAS DE PREÇO DETECTADAS*\n`);
        opps.forEach((o, i) => {
          const pNovo = parseFloat(o.preco_novo || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
          const pAntigo = parseFloat(o.preco_anterior || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
          const desc = Math.abs(parseFloat(o.porcentagem_queda || 0)).toFixed(0);
          const link = o.url || "";
          blocks.push(`✅ *${o.name || "Produto"}*`);
          blocks.push(`~~De R$ ${pAntigo}~~ → *R$ ${pNovo}* (-${desc}%)`);
          if (link) blocks.push(`🛒 ${link}`);
          blocks.push("");
        });
      }
      const { data: ml } = await supabase.from("products_trend").select("*").eq("platform", "Mercado Livre").order("ranking", { ascending: true }).limit(3);
      const { data: amz } = await supabase.from("products_trend").select("*").eq("platform", "Amazon").order("ranking", { ascending: true }).limit(3);
      const { data: shopRaw } = await supabase.from("shopee_trend").select("*").order("rating_star", { ascending: false }).limit(10);
      const shop = shopRaw
        ? shopRaw
            .sort((a, b) => (b.rating_star || 0) - (a.rating_star || 0))
            .filter((p, i, arr) => arr.findIndex(x => x.name === p.name) === i)
            .slice(0, 3)
        : [];

      if (amz?.length) {
        blocks.push(`🛒 *AMAZON — TOP PROMOÇÕES*\n`);
        amz.forEach((p, i) => {
          const price = parseFloat(p.price_current || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
          blocks.push(`${i + 1}. *${p.name}*`);
          blocks.push(`💰 R$ ${price}`);
          if (p.url) blocks.push(`🔗 ${p.url}`);
          blocks.push("");
        });
      }
      if (ml?.length) {
        blocks.push(`🟡 *MERCADO LIVRE — TOP PROMOÇÕES*\n`);
        ml.forEach((p, i) => {
          const price = parseFloat(p.price_current || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
          blocks.push(`${i + 1}. *${p.name}*`);
          blocks.push(`💰 R$ ${price}`);
          if (p.url) blocks.push(`🔗 ${p.url}`);
          blocks.push("");
        });
      }
      if (shop?.length) {
        blocks.push(`🔴 *SHOPEE — TOP PROMOÇÕES*\n`);
        shop.forEach((p, i) => {
          const price = parseFloat(p.price || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
          blocks.push(`${i + 1}. *${p.name}*`);
          blocks.push(`💰 R$ ${price}`);
          if (p.url_product) blocks.push(`🔗 ${p.url_product}`);
          blocks.push("");
        });
      }
    }
    blocks.push(`⚡ *Aproveite antes que acabe!*`);
    blocks.push(`🚀 Gerado por *Trend Hunter*`);
    res.json({ content: blocks.join("\n"), generated_at: new Date().toISOString() });
  } catch (error) {
    console.error("Erro daily content:", error);
    res.status(500).json({ error: error.message });
  }
});

// GET /api/compare?q=keyword — comparar produto entre plataformas
app.get("/api/compare", async (req, res) => {
  try {
    const { q } = req.query;
    if (!q) return res.status(400).json({ error: "Parâmetro 'q' é obrigatório" });
    const results = [];
    if (supabase) {
      const { data: prod } = await supabase
        .from("products_trend")
        .select("*")
        .ilike("name", `%${q}%`)
        .order("ranking", { ascending: true })
        .limit(10);
      if (prod) results.push(...prod.map(p => ({ ...p, source_table: "products_trend" })));
      const { data: shop } = await supabase
        .from("shopee_trend")
        .select("*")
        .ilike("name", `%${q}%`)
        .order("sales", { ascending: false })
        .limit(10);
      if (shop) results.push(...shop.map(s => ({ ...s, source_table: "shopee_trend", platform: "Shopee", price_current: s.price })));
    }
    const grouped = {};
    results.forEach(r => {
      const key = r.platform || "desconhecido";
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(r);
    });
    res.json({ query: q, data: results, grouped, total: results.length });
  } catch (error) {
    console.error("Erro compare:", error);
    res.status(500).json({ error: error.message });
  }
});

// Fallback route for SPA - serve index.html for non-API routes
app.get("*", (req, res) => {
  // Don't redirect API routes
  if (req.path.startsWith("/api")) {
    return res.status(404).json({ error: "API endpoint not found" });
  }
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`🚀 Trend Hunter rodando na porta ${PORT}`);
  console.log(`📊 Frontend: http://localhost:${PORT}`);
  console.log(`🔧 API: http://localhost:${PORT}/api`);
});
