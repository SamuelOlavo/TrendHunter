// JavaScript do Dashboard Trend Hunter

// Configuração API Backend
const API_BASE_URL = window.location.origin;

// Variáveis globais
let currentData = [];
let platformChart, categoryChart, rankingChart;
let currentChartFilters = {
  platform: "all",
  category: "top10",
  ranking: "top5",
};
let opportunitiesData = [];

// Inicialização
document.addEventListener("DOMContentLoaded", async function () {
  // Definir data padrão como HOJE para ambos os campos
  const today = new Date();

  const formatDate = (date) => {
    const day = String(date.getDate()).padStart(2, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const hojeFormatado = formatDate(today);
  document.getElementById("dateTo").value = hojeFormatado;
  document.getElementById("dateFrom").value = hojeFormatado;

  // Agora o loadData vai respeitar as datas definidas acima
  await loadData();
  await populateFilters();
  await loadOpportunities();
  await loadPodium();
  setupEventListeners();
});

// Carregar dados via API Backend (Ajustado com camelCase idêntico ao Backend)
async function loadData() {
  try {
    console.log(" Conectando à API para dados completos:", API_BASE_URL);

    const dateFrom = document.getElementById("dateFrom").value;
    const dateTo = document.getElementById("dateTo").value;

    const isoDateFrom = convertToISODate(dateFrom);
    const isoDateTo = convertToISODate(dateTo);

    const params = new URLSearchParams();
    // CRUCIAL: Utilizar 'dateFrom' e 'dateTo' correspondendo ao backend
    if (isoDateFrom) params.append("dateFrom", isoDateFrom);
    if (isoDateTo) params.append("dateTo", isoDateTo);

    const urlCompleta = `${API_BASE_URL}/api/analytics-full?${params.toString()}`;
    console.log(" URL de carga de dados utilizada:", urlCompleta);

    const response = await fetch(urlCompleta, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const result = await response.json();

    if (!result || result.error) {
      console.error(
        "Erro reportado pela API:",
        result?.error || "Resposta vazia",
      );
      showError(
        `Erro ao carregar dados: ${result?.error || "Erro desconhecido"}`,
      );
      return;
    }

    const data = result.data || [];
    console.log(
      " Dados carregados para renderização:",
      data.length,
      "produtos",
    );

    currentData = data;
    updateDashboard(currentData);
    updateTable(currentData);
  } catch (error) {
    console.error(" Erro ao carregar dados:", error);
    showError(`Falha ao carregar dados: ${error.message}`);
  }
}

// Atualizar dashboard
function updateDashboard(data) {
  // KPIs
  document.getElementById("totalProducts").textContent =
    data.length.toLocaleString("pt-BR");

  const avgPrice =
    data.reduce((sum, item) => sum + parseFloat(item.price_current || 0), 0) /
    data.length;
  document.getElementById("avgPrice").textContent =
    `R$ ${avgPrice.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

  const platforms = [...new Set(data.map((item) => item.platform))];
  document.getElementById("totalPlatforms").textContent = platforms.length;

  const categories = [...new Set(data.map((item) => item.category))];
  document.getElementById("totalCategories").textContent = categories.length;

  // Gráficos
  updatePlatformChart(data);
  updateCategoryChart(data);
  updateRankingChart(data);
}

// Gráfico de Platforms
function updatePlatformChart(data) {
  const platformCounts = {};
  data.forEach((item) => {
    platformCounts[item.platform] = (platformCounts[item.platform] || 0) + 1;
  });

  const ctx = document.getElementById("platformChart").getContext("2d");
  if (platformChart) platformChart.destroy();

  platformChart = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: Object.keys(platformCounts),
      datasets: [
        {
          data: Object.values(platformCounts),
          backgroundColor: ["#ffe600", "#ff9900"],
          borderWidth: 2,
          borderColor: "#fff",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "bottom" },
      },
    },
  });
}

// Gráfico de Categorias
function updateCategoryChart(data) {
  const categoryCounts = {};
  data.forEach((item) => {
    categoryCounts[item.category] = (categoryCounts[item.category] || 0) + 1;
  });

  let sortedCategories = Object.entries(categoryCounts).sort(
    ([, a], [, b]) => b - a,
  );

  // Aplicar filtro de quantidade
  if (currentChartFilters.category === "top5") {
    sortedCategories = sortedCategories.slice(0, 5);
  } else if (currentChartFilters.category === "top10") {
    sortedCategories = sortedCategories.slice(0, 10);
  }
  // 'all' não aplica limite

  const ctx = document.getElementById("categoryChart").getContext("2d");
  if (categoryChart) categoryChart.destroy();

  // Mudar para pizza se tiver muitas categorias
  const chartType = sortedCategories.length > 8 ? "pie" : "bar";

  categoryChart = new Chart(ctx, {
    type: chartType,
    data: {
      labels: sortedCategories.map(([cat]) => cat),
      datasets: [
        {
          label: "Quantidade",
          data: sortedCategories.map(([, count]) => count),
          backgroundColor:
            chartType === "pie"
              ? [
                  "#ff6384",
                  "#36a2eb",
                  "#ffce56",
                  "#4bc0c0",
                  "#9966ff",
                  "#ff9f40",
                  "#ff6384",
                  "#c9cbcf",
                  "#4bc0c0",
                  "#ff6384",
                  "#36a2eb",
                  "#ffce56",
                  "#4bc0c0",
                  "#9966ff",
                  "#ff9f40",
                ]
              : "#3b82f6",
          borderColor: chartType === "pie" ? "#fff" : "#1d4ed8",
          borderWidth: 1,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales:
        chartType === "bar"
          ? {
              y: { beginAtZero: true },
            }
          : {},
      plugins: {
        legend:
          chartType === "pie"
            ? {
                position: "right",
                labels: {
                  boxWidth: 12,
                  padding: 10,
                  font: { size: 11 },
                },
              }
            : { display: false },
      },
    },
  });
}

// Gráfico de Evolução de Ranking
function updateRankingChart(data) {
  // Agrupar produtos por nome e coletar evolução de ranking
  const productEvolution = {};

  data.forEach((item) => {
    const productName = item.name || "";
    if (productName) {
      if (!productEvolution[productName]) {
        productEvolution[productName] = {
          rankings: [],
          dates: [],
          platform: item.platform,
          category: item.category,
        };
      }
      productEvolution[productName].rankings.push(
        parseInt(item.ranking) || 999,
      );
      productEvolution[productName].dates.push(item.data);
    }
  });

  // Filtrar produtos com múltiplas aparições
  const multiAppearanceProducts = Object.entries(productEvolution)
    .filter(([, evolution]) => evolution.rankings.length > 1)
    .map(([name, evolution]) => ({
      name,
      ...evolution,
    }));

  // Ordenar por frequência de aparição
  multiAppearanceProducts.sort((a, b) => b.rankings.length - a.rankings.length);

  // Aplicar filtro de quantidade
  let displayProducts = multiAppearanceProducts;
  if (currentChartFilters.ranking === "top5") {
    displayProducts = multiAppearanceProducts.slice(0, 5);
  } else if (currentChartFilters.ranking === "top10") {
    displayProducts = multiAppearanceProducts.slice(0, 10);
  }

  // Preparar datasets para o gráfico de linhas
  const datasets = displayProducts.map((product, index) => {
    const colors = [
      "#d4ff3f",
      "#ff6b6b",
      "#4ecdc4",
      "#45b7d1",
      "#f9ca24",
      "#6c5ce7",
      "#a29bfe",
      "#fd79a8",
      "#fdcb6e",
      "#e17055",
    ];

    // Ordenar por data - melhorar parsing para formato dd/MM/yyyy
    const sortedData = product.dates
      .map((date, i) => {
        // Tentar fazer parse da data no formato dd/MM/yyyy
        const dateParts = date.split("/");
        if (dateParts.length === 3) {
          const [day, month, year] = dateParts;
          const dateObj = new Date(`${year}-${month}-${day}`);
          // Verificar se a data é válida
          if (!isNaN(dateObj.getTime())) {
            return {
              x: date,
              y: product.rankings[i],
              dateObj: dateObj, // Para ordenação correta
            };
          }
        }
        // Se a data for inválida, não incluir no dataset
        return null;
      })
      .filter((item) => item !== null) // Remover datas inválidas
      .sort((a, b) => a.dateObj - b.dateObj);

    return {
      label:
        product.name.length > 25
          ? product.name.substring(0, 22) + "..."
          : product.name,
      data: sortedData,
      borderColor: colors[index % colors.length],
      backgroundColor: colors[index % colors.length] + "20",
      borderWidth: 2,
      tension: 0.3,
      fill: false,
      pointRadius: 4,
      pointHoverRadius: 6,
    };
  });

  const ctx = document.getElementById("rankingChart").getContext("2d");
  if (rankingChart) rankingChart.destroy();

  rankingChart = new Chart(ctx, {
    type: "line",
    data: {
      datasets: datasets,
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: "index",
        intersect: false,
      },
      plugins: {
        legend: {
          position: "right",
          labels: {
            boxWidth: 12,
            padding: 10,
            font: { size: 11 },
            color: "#ffffff",
          },
        },
        tooltip: {
          backgroundColor: "#1a1a1a",
          titleColor: "#ffffff",
          bodyColor: "#ffffff",
          borderColor: "#d4ff3f",
          borderWidth: 1,
          padding: 12,
          cornerRadius: 8,
          displayColors: true,
          callbacks: {
            label: function (context) {
              return `${context.dataset.label}: Ranking #${context.parsed.y}`;
            },
          },
        },
        title: {
          display: true,
          text: "Evolução de Ranking (linha para baixo = melhora)",
          color: "#ffffff",
          font: { size: 12 },
        },
      },
      scales: {
        x: {
          title: {
            display: true,
            text: "Data",
            color: "#ffffff",
          },
          ticks: {
            color: "#ffffff",
          },
          grid: {
            color: "#ffffff10",
          },
        },
        y: {
          reverse: true, // Ranking 1 é o melhor (topo)
          title: {
            display: true,
            text: "Ranking",
            color: "#ffffff",
          },
          ticks: {
            color: "#ffffff",
          },
          grid: {
            color: "#ffffff10",
          },
        },
      },
    },
  });
}

// Carregar categorias para filtros
async function populateFilters() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/categories`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const result = await response.json();
    const categories = Array.isArray(result) ? result : result.data || [];
    const categoryFilter = document.getElementById("categoryFilter");

    // Limpar opções existentes (exceto "Todas")
    while (categoryFilter.children.length > 1) {
      categoryFilter.removeChild(categoryFilter.lastChild);
    }

    // Adicionar categorias
    if (Array.isArray(categories)) {
      categories.forEach((category) => {
        const option = document.createElement("option");
        option.value = category;
        option.textContent = category;
        categoryFilter.appendChild(option);
      });
    }
  } catch (error) {
    console.error("Erro ao carregar categorias:", error);
  }
}

// Carregar oportunidades de preço
async function loadOpportunities() {
  try {
    console.log("Carregando oportunidades de preço...");

    const response = await fetch(`${API_BASE_URL}/api/opportunities`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const result = await response.json();
    const opportunities = Array.isArray(result) ? result : result.data || [];
    opportunitiesData = opportunities;
    console.log("Oportunidades encontradas:", opportunitiesData.length);

    displayOpportunities(opportunitiesData);
  } catch (error) {
    console.error("Erro ao carregar oportunidades:", error);
    showError(`Falha ao carregar oportunidades: ${error.message}`);
  }
}

// Carregar pódio dos 5 produtos com maior frequência por plataforma
async function loadPodium() {
  try {
    console.log("Carregando pódio de produtos...");

    // Usar os dados já carregados em currentData
    if (!currentData || currentData.length === 0) {
      console.log("Nenhum dado disponível para o pódio");
      return;
    }

    // Separar produtos por plataforma
    const mlProducts = {};
    const amazonProducts = {};
    const shopeeProducts = {};

    currentData.forEach((item) => {
      const productName = item.name;
      const platform = item.platform.toLowerCase();

      let productMap;
      if (platform.includes("mercado")) {
        productMap = mlProducts;
      } else if (platform.includes("amazon")) {
        productMap = amazonProducts;
      } else if (platform.includes("shopee")) {
        productMap = shopeeProducts;
      } else {
        return; // Ignorar outras plataformas
      }

      if (productMap[productName]) {
        productMap[productName].count++;
        // Atualizar informações mais recentes
        if (item.scraped_at > productMap[productName].lastSeen) {
          productMap[productName].lastSeen = item.scraped_at;
          productMap[productName].platform = item.platform;
          productMap[productName].category = item.category;
          productMap[productName].ranking = item.ranking;
          productMap[productName].url = item.url;
        }
      } else {
        productMap[productName] = {
          count: 1,
          name: productName,
          platform: item.platform,
          category: item.category,
          ranking: item.ranking,
          url: item.url,
          lastSeen: item.scraped_at,
        };
      }
    });

    // Ordenar por frequência e pegar os top 5 de cada plataforma
    const topML = Object.values(mlProducts)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const topAmazon = Object.values(amazonProducts)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    // Para Shopee, ordenar por ranking_score (sales * rating_star)
    const topShopee = Object.values(shopeeProducts)
      .sort((a, b) => (b.ranking_score || 0) - (a.ranking_score || 0))
      .slice(0, 5);

    console.log("Top 5 ML:", topML);
    console.log("Top 5 Amazon:", topAmazon);
    console.log("Top 5 Shopee:", topShopee);

    displayPlatformPodium("ml", topML);
    displayPlatformPodium("amazon", topAmazon);
    displayPlatformPodium("shopee", topShopee);
  } catch (error) {
    console.error("Erro ao carregar pódio:", error);
    document.getElementById("mlPodiumContainer").innerHTML = `
      <div class="text-center text-red-400 py-6">
        <i class="fas fa-exclamation-triangle text-xl mb-2"></i>
        <p class="text-sm">Erro ao carregar pódio ML</p>
      </div>
    `;
    document.getElementById("amazonPodiumContainer").innerHTML = `
      <div class="text-center text-red-400 py-6">
        <i class="fas fa-exclamation-triangle text-xl mb-2"></i>
        <p class="text-sm">Erro ao carregar pódio Amazon</p>
      </div>
    `;
    document.getElementById("shopeePodiumContainer").innerHTML = `
      <div class="text-center text-red-400 py-6">
        <i class="fas fa-exclamation-triangle text-xl mb-2"></i>
        <p class="text-sm">Erro ao carregar pódio Shopee</p>
      </div>
    `;
  }
}

// Exibir pódio dos produtos por plataforma
function displayPlatformPodium(platform, topProducts) {
  const containerId =
    platform === "ml"
      ? "mlPodiumContainer"
      : platform === "amazon"
        ? "amazonPodiumContainer"
        : "shopeePodiumContainer";
  const container = document.getElementById(containerId);

  if (!topProducts || topProducts.length === 0) {
    container.innerHTML = `
      <div class="text-center text-gray-400 py-6">
        <i class="fas fa-trophy text-xl mb-2"></i>
        <p class="text-sm">Nenhum produto encontrado</p>
      </div>
    `;
    return;
  }

  const positionClasses = ["gold", "silver", "bronze", "other", "other"];
  const positionIcons = ["🥇", "🥈", "🥉", "4️⃣", "5️⃣"];
  const linkClass =
    platform === "ml"
      ? "ml-link"
      : platform === "amazon"
        ? "amazon-link"
        : "shopee-link";
  const itemClass =
    platform === "ml" ? "ml" : platform === "amazon" ? "amazon" : "shopee";

  container.innerHTML = topProducts
    .map((product, index) => {
      const positionClass = positionClasses[index];
      const positionIcon = positionIcons[index];

      return `
      <div class="podium-item podium-item-platform ${itemClass}" onclick="window.open('${product.url}', '_blank')">
        <div class="podium-position ${positionClass}">
          ${positionIcon}
        </div>
        <div class="podium-info">
          <div class="podium-name">${product.name}</div>
          <div class="podium-details">
            <div class="podium-frequency">
              <i class="fas fa-chart-line mr-1"></i>
              ${product.count} aparições
            </div>
            <div class="podium-category text-xs">
              <i class="fas fa-tag mr-1"></i>
              ${product.category}
            </div>
            <div class="text-xs">
              <i class="fas fa-trophy mr-1"></i>
              Ranking #${product.ranking}
            </div>
            <div class="mt-2">
              <a href="${product.url}" target="_blank" class="podium-link ${linkClass}" onclick="event.stopPropagation()">
                <i class="fas fa-external-link-alt mr-1"></i>
                Ver Produto
              </a>
            </div>
          </div>
        </div>
      </div>
    `;
    })
    .join("");
}

// Exibir oportunidades de preço
function displayOpportunities(opportunities) {
  const container = document.getElementById("opportunitiesContainer");
  const noOpportunities = document.getElementById("noOpportunities");

  // Validar se opportunities é um array
  if (!Array.isArray(opportunities) || opportunities.length === 0) {
    container.innerHTML = "";
    noOpportunities.classList.remove("hidden");
    return;
  }

  noOpportunities.classList.add("hidden");

  container.innerHTML = opportunities
    .map(
      (opp) => `
        <div class="opportunity-card bg-[#0f0f0f] border border-white/10 rounded-lg p-4 hover:border-[#d4ff3f]/30 transition-all">
            <div class="flex justify-between items-start mb-3">
                <div class="flex-1">
                    <h4 class="font-semibold text-white text-sm mb-1 line-clamp-2">${opp.name}</h4>
                    <div class="flex items-center gap-2 mb-2">
                      <span class="platform-badge ${
                        opp.platform.toLowerCase().includes("mercado")
                          ? "ml-badge"
                          : opp.platform.toLowerCase().includes("shopee")
                            ? "shopee-badge"
                            : "amazon-badge"
                      }">
      ${opp.platform}
</span>
                        <span class="text-xs text-gray-400">${opp.category}</span>
                    </div>
                </div>
                <div class="text-right">
                    <div class="text-xs text-gray-400 mb-1">Ranking</div>
                    <div class="text-lg font-bold text-[#d4ff3f]">#${opp.ranking}</div>
                </div>
            </div>
            
            <div class="flex justify-between items-center mb-3">
                <div>
                    <div class="text-xs text-gray-400">Preço Anterior</div>
                    <div class="text-sm font-medium text-gray-400 line-through">R$ ${parseFloat(opp.preco_anterior).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</div>
                    <div class="text-xs text-gray-400">Preço Atual</div>
                    <div class="text-lg font-bold text-white">R$ ${parseFloat(opp.preco_novo).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</div>
                </div>
                <div class="text-right">
                    <div class="text-xs text-gray-400">Queda de Preço</div>
                    <div class="text-sm font-semibold text-green-400">
                        -${Math.abs(parseFloat(opp.porcentagem_queda)).toFixed(1)}%
                    </div>
                    <div class="text-xs text-green-400 mt-1">
                        Economia: R$ ${(parseFloat(opp.preco_anterior) - parseFloat(opp.preco_novo)).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </div>
                </div>
            </div>
            
            <div class="flex justify-between items-center">
                <div class="text-xs text-gray-400">
                    <i class="fas fa-calendar-alt mr-1"></i>
                    ${new Date(opp.scraped_at).toLocaleDateString("pt-BR")}
                </div>
                <a href="${opp.url}" target="_blank" rel="noopener"
                   class="text-xs text-[#d4ff3f] hover:text-white transition">
                    Ver Produto <i class="fas fa-external-link-alt ml-1"></i>
                </a>
            </div>
        </div>
    `,
    )
    .join("");
}

// Atualizar tabela de dados
function updateTable(data) {
  const tbody = document.getElementById("tableBody");
  tbody.innerHTML = "";

  data.slice(0, 50).forEach((item) => {
    const row = document.createElement("tr");
    row.className = "hover:bg-[#2a2a2a] transition-colors";
    row.innerHTML = `
            <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-300">
                <span class="platform-badge ${item.platform.toLowerCase().includes("mercado") ? "ml-badge" : item.platform.toLowerCase().includes("amazon") ? "amazon-badge" : "shopee-badge"}">
                    ${item.platform}
                </span>
            </td>
            <td class="px-6 py-4 text-sm text-gray-300 max-w-xs truncate" title="${item.name}">
                ${item.name}
            </td>
            <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-300">
                ${item.category}
            </td>
            <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-300">
                #${item.ranking}
            </td>
            <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-300">
                R$ ${parseFloat(item.price_current).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </td>
            <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-300">
                ${item.data}
            </td>
            <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-300">
                <div class="flex items-center gap-1">
                    <a href="${item.url}" target="_blank" rel="noopener noreferrer"
                       class="text-[#d4ff3f] hover:text-white transition p-1" title="Abrir">
                        <i class="fas fa-external-link-alt"></i>
                    </a>
                    <button onclick="addToWatchlist('${item.id}', '${item.name?.replace(/'/g, "\\'")}', '${item.platform}', '${item.category}', ${item.price_current})"
                            class="text-blue-400 hover:text-blue-300 transition p-1" title="Assistir preço">
                        <i class="fas fa-bell"></i>
                    </button>
                    <button onclick="copyWhatsAppTemplate('${item.id}')"
                            class="text-green-400 hover:text-green-300 transition p-1" title="Copiar para WhatsApp">
                        <i class="fab fa-whatsapp"></i>
                    </button>
                    <button onclick="compareProduct('${item.name?.replace(/'/g, "\\'")}')"
                            class="text-purple-400 hover:text-purple-300 transition p-1" title="Comparar">
                        <i class="fas fa-balance-scale"></i>
                    </button>
                </div>
            </td>
        `;
    tbody.appendChild(row);
  });
}

// Event Listeners
function setupEventListeners() {
  // Filtros
  document
    .getElementById("applyFilters")
    .addEventListener("click", applyFilters);
  document
    .getElementById("clearFilters")
    .addEventListener("click", clearFilters);
  document
    .getElementById("todayFilter")
    .addEventListener("click", setTodayFilter);

  // Refresh
  document.getElementById("refreshBtn").addEventListener("click", loadData);
  document.getElementById("exportBtn").addEventListener("click", exportData);
  document
    .getElementById("refreshOpportunities")
    .addEventListener("click", loadOpportunities);

  // Watchlist
  document.getElementById("loadWatchlistBtn").addEventListener("click", loadWatchlist);

  // Daily Content
  document.getElementById("refreshDailyContent").addEventListener("click", loadDailyContent);

  // Compare
  document.getElementById("compareSearchBtn").addEventListener("click", handleCompareSearch);
  document.getElementById("compareSearch").addEventListener("keydown", (e) => {
    if (e.key === "Enter") handleCompareSearch();
  });

  // Filtros dos Gráficos - Platform
  document.getElementById("platformChartAll").addEventListener("click", () => {
    updateChartFilter("platform", "all", "platformChart");
  });
  document.getElementById("platformChartML").addEventListener("click", () => {
    updateChartFilter("platform", "ml", "platformChart");
  });
  document.getElementById("platformChartAZ").addEventListener("click", () => {
    updateChartFilter("platform", "amazon", "platformChart");
  });
  document.getElementById("platformChartSH").addEventListener("click", () => {
    updateChartFilter("platform", "shopee", "platformChart");
  });

  // Filtros dos Gráficos - Categoria
  document
    .getElementById("categoryChartTop10")
    .addEventListener("click", () => {
      updateChartFilter("category", "top10", "categoryChart");
    });
  document.getElementById("categoryChartTop5").addEventListener("click", () => {
    updateChartFilter("category", "top5", "categoryChart");
  });
  document.getElementById("categoryChartAll").addEventListener("click", () => {
    updateChartFilter("category", "all", "categoryChart");
  });

  // Filtros dos Gráficos - Ranking
  document.getElementById("rankingChartTop5").addEventListener("click", () => {
    updateChartFilter("ranking", "top5", "rankingChart");
  });
  document.getElementById("rankingChartTop10").addEventListener("click", () => {
    updateChartFilter("ranking", "top10", "rankingChart");
  });
}

// Atualizar filtros dos gráficos
function updateChartFilter(chartType, filterValue, buttonId) {
  currentChartFilters[chartType] = filterValue;

  // Atualizar estilo dos botões
  const buttons = document.querySelectorAll(`[id^="${buttonId}"]`);
  buttons.forEach((btn) => {
    btn.classList.remove("bg-[#d4ff3f]", "text-black");
    btn.classList.add(
      "bg-[#1a1a1a]",
      "border",
      "border-white/10",
      "text-gray-400",
    );
  });

  const activeBtn = document.getElementById(
    buttonId + filterValue.charAt(0).toUpperCase() + filterValue.slice(1),
  );
  if (activeBtn) {
    activeBtn.classList.remove(
      "bg-[#1a1a1a]",
      "border",
      "border-white/10",
      "text-gray-400",
    );
    activeBtn.classList.add("bg-[#d4ff3f]", "text-black");
  }

  // Atualizar gráficos com dados filtrados
  updateChartsWithFilters();
}

// Atualizar gráficos com filtros
function updateChartsWithFilters() {
  let filteredData = [...currentData];

  // Aplicar filtro de platform
  if (currentChartFilters.platform === "ml") {
    filteredData = filteredData.filter(
      (item) => item.platform === "Mercado Livre",
    );
  } else if (currentChartFilters.platform === "amazon") {
    filteredData = filteredData.filter((item) => item.platform === "Amazon");
  } else if (currentChartFilters.platform === "shopee") {
    filteredData = filteredData.filter((item) => item.platform === "Shopee");
  }
  // Se for "all", não filtra (mostra todos os dados)

  // Atualizar gráficos
  updatePlatformChart(filteredData);
  updateCategoryChart(filteredData);
  updateRankingChart(filteredData);
}

// Definir filtro para hoje
function setTodayFilter() {
  const today = new Date();
  const day = String(today.getDate()).padStart(2, "0");
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const year = today.getFullYear();
  const formattedDate = `${day}/${month}/${year}`;

  document.getElementById("dateFrom").value = formattedDate;
  document.getElementById("dateTo").value = formattedDate;

  console.log("Data de hoje definida:", formattedDate);
  console.log("Data de hoje em ISO:", convertToISODate(formattedDate));
  applyFilters();
}

// Função para converter data dd/MM/yyyy para formato ISO (para scraped_at)
function convertToISODate(dateString) {
  if (
    !dateString ||
    typeof dateString !== "string" ||
    !dateString.includes("/")
  ) {
    return null;
  }

  // Divide "26/04/2026" em [26, 04, 2026]
  const parts = dateString.trim().split("/");
  if (parts.length !== 3) return null;

  const [day, month, year] = parts;

  // Retorna apenas "2026-04-26" (o backend cuidará do resto)
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

// Aplicar filtros
async function applyFilters() {
  try {
    console.log("Aplicando filtros com dados completos...");

    const platform = document.getElementById("platformFilter").value;
    const category = document.getElementById("categoryFilter").value;
    const dateFrom = document.getElementById("dateFrom").value;
    const dateTo = document.getElementById("dateTo").value;

    // Converter datas para formato ISO (para scraped_at)
    const isoDateFrom = convertToISODate(dateFrom);
    const isoDateTo = convertToISODate(dateTo);

    console.log("Filtros selecionados:", {
      platform,
      category,
      dateFrom: dateFrom,
      dateTo: dateTo,
      isoDateFrom,
      isoDateTo,
    });

    // Construir query params
    const params = new URLSearchParams();
    if (platform) params.append("platform", platform);
    if (category) params.append("category", category);
    if (isoDateFrom) params.append("dateFrom", isoDateFrom);
    if (isoDateTo) params.append("dateTo", isoDateTo);

    const fullUrl = `${API_BASE_URL}/api/analytics-full?${params}`;
    console.log("URL completa:", fullUrl);

    const response = await fetch(fullUrl, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
      },
    });

    console.log("Status da resposta:", response.status);

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Erro HTTP:", response.status, errorText);
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const result = await response.json();

    // NOVO: Proteção para não quebrar o dashboard se a busca falhar
    if (!result || result.error) {
      console.error("Erro nos filtros:", result?.error);
      showError(result?.error || "Erro ao aplicar filtros");
      return;
    }

    const filteredData = result.data || [];

    console.log("Resposta da API:", result);
    console.log("Dados filtrados completos:", filteredData.length, "produtos");
    console.log(
      "Total real na tabela com filtros:",
      result.total || "desconhecido",
    );

    updateTable(filteredData);
    updateDashboard(filteredData);

    // Mostrar feedback visual com estatísticas reais
    if (filteredData.length === 0) {
      showError("Nenhum produto encontrado para os filtros selecionados");
    } else {
      console.log("Filtros aplicados com sucesso!");
      if (result.total && result.total > 100) {
        console.log(
          ` Análise completa com filtros: ${filteredData.length} produtos de ${result.total} totais`,
        );
      }
    }
  } catch (error) {
    console.error("Erro ao aplicar filtros:", error);
    showError(`Falha ao aplicar filtros: ${error.message}`);
  }
}

// Limpar filtros
function clearFilters() {
  document.getElementById("platformFilter").value = "";
  document.getElementById("categoryFilter").value = "";
  document.getElementById("dateFrom").value = "";
  document.getElementById("dateTo").value = "";
  updateTable(currentData);
  updateDashboard(currentData);
}

// Exportar dados
function exportData() {
  const csv = [
    ["Platform", "Produto", "Categoria", "Ranking", "Preço", "Data", "URL"],
    ...currentData.map((item) => [
      item.platform,
      item.name,
      item.category,
      item.ranking,
      item.price_current,
      item.data,
      item.url,
    ]),
  ]
    .map((row) => row.join(","))
    .join("\n");

  const blob = new Blob([csv], { type: "text/csv" });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `trend_hunter_${new Date().toISOString().split("T")[0]}.csv`;
  a.click();
}

// Error handling
function showError(message) {
  const div = document.createElement("div");
  div.className =
    "fixed top-4 right-4 bg-red-500 text-white px-6 py-3 rounded-lg shadow-lg z-50";
  div.innerHTML = `<i class="fas fa-exclamation-triangle mr-2"></i>${message}`;
  document.body.appendChild(div);
  setTimeout(() => div.remove(), 3000);
}

// --- WATCHLIST FUNCTIONS ---

function getWatchlistEmail() {
  let email = document.getElementById("watchlistEmail").value.trim();
  if (!email) {
    email = prompt("Digite seu email para gerenciar sua watchlist:");
    if (email) document.getElementById("watchlistEmail").value = email;
  }
  return email;
}

async function addToWatchlist(productId, productName, platform, category, price) {
  const email = getWatchlistEmail();
  if (!email || !productId) return;

  try {
    const response = await fetch("/api/watchlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_email: email,
        product_id: String(productId),
        product_name: productName,
        platform,
        category,
        price_current: price,
      }),
    });
    const result = await response.json();
    if (response.ok) {
      showSuccess("Produto adicionado à watchlist!");
    } else {
      showError(result.error || "Erro ao adicionar");
    }
  } catch (err) {
    showError("Erro ao conectar com o servidor");
  }
}

async function loadWatchlist() {
  const email = getWatchlistEmail();
  if (!email) return;

  const container = document.getElementById("watchlistContainer");
  container.innerHTML = `<div class="text-center text-gray-400 py-6"><i class="fas fa-spinner fa-spin text-2xl mb-3"></i><p>Carregando watchlist...</p></div>`;

  try {
    const [watchRes, alertRes] = await Promise.all([
      fetch(`/api/watchlist?email=${encodeURIComponent(email)}`),
      fetch(`/api/watchlist/alerts?email=${encodeURIComponent(email)}`),
    ]);

    const watchData = await watchRes.json();
    const alertData = await alertRes.json();
    const items = watchData.data || [];
    const alerts = alertData.data || [];

    if (items.length === 0) {
      container.innerHTML = `
        <div class="text-center text-gray-400 py-6">
          <i class="fas fa-inbox text-3xl mb-3 opacity-50"></i>
          <p>Nenhum produto na watchlist ainda</p>
          <p class="text-xs mt-2">Clique no <i class="fas fa-bell text-blue-400"></i> ao lado de um produto para adicionar</p>
        </div>`;
      return;
    }

    const alertIds = new Set(alerts.map((a) => a.product_id));

    container.innerHTML = `
      <div class="mb-3 flex items-center gap-2 text-sm">
        <span class="bg-[#d4ff3f]/20 text-[#d4ff3f] px-2 py-1 rounded">${items.length} produtos</span>
        ${alerts.length > 0 ? `<span class="bg-red-500/20 text-red-400 px-2 py-1 rounded">${alerts.length} alertas de queda!</span>` : ''}
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        ${items.map((item) => {
          const alert = alerts.find((a) => a.product_id === item.product_id);
          const price = parseFloat(item.price_when_added || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
          return `
            <div class="bg-[#0f0f0f] border ${alert ? 'border-red-500/30' : 'border-white/10'} rounded-lg p-3 ${alert ? 'hover:border-red-500/50' : 'hover:border-[#d4ff3f]/30'} transition">
              <div class="flex justify-between items-start mb-2">
                <h4 class="font-semibold text-sm text-white line-clamp-2 flex-1">${item.product_name || "Produto"}</h4>
                <button onclick="removeFromWatchlist(${item.id})" class="text-red-400 hover:text-red-300 ml-2" title="Remover">
                  <i class="fas fa-times"></i>
                </button>
              </div>
              <div class="flex items-center gap-2 text-xs text-gray-400 mb-2">
                <span class="platform-badge ${
                  item.platform?.toLowerCase().includes("mercado") ? "ml-badge" :
                  item.platform?.toLowerCase().includes("shopee") ? "shopee-badge" : "amazon-badge"
                }">${item.platform || "N/A"}</span>
                <span>${item.category || ""}</span>
              </div>
              <div class="flex justify-between items-center">
                <span class="text-white font-bold text-sm">R$ ${price}</span>
                ${alert ? `<span class="bg-red-500/20 text-red-400 text-xs px-2 py-1 rounded font-bold">-${alert.drop_pct}%</span>` : ''}
              </div>
              ${alert ? `<p class="text-green-400 text-xs mt-1">💰 Economia: R$ ${alert.savings}</p>` : ''}
            </div>
          `;
        }).join("")}
      </div>`;
  } catch (err) {
    container.innerHTML = `<div class="text-center text-red-400 py-6"><i class="fas fa-exclamation-triangle text-2xl mb-3"></i><p>Erro ao carregar watchlist</p></div>`;
  }
}

async function removeFromWatchlist(id) {
  try {
    await fetch(`/api/watchlist/${id}`, { method: "DELETE" });
    loadWatchlist();
  } catch (err) {
    showError("Erro ao remover");
  }
}

// --- WHATSAPP TEMPLATE ---

async function copyWhatsAppTemplate(productId) {
  try {
    const response = await fetch(`/api/whatsapp-template/${productId}`);
    const result = await response.json();

    if (!response.ok || !result.template) {
      showError(result.error || "Erro ao gerar template");
      return;
    }

    if (result.image_url) {
      try {
        const imgResp = await fetch(`/api/proxy-image?url=${encodeURIComponent(result.image_url)}`);
        if (imgResp.ok) {
          const blob = await imgResp.blob();
          const imageItem = new ClipboardItem({
            [blob.type]: blob,
            "text/plain": new Blob([result.template], { type: "text/plain" })
          });
          await navigator.clipboard.write([imageItem]);
          showSuccess("Imagem + texto copiados! Cole no WhatsApp 📱");
          return;
        }
      } catch (imgErr) {
        console.warn("Falha ao copiar imagem, copiando apenas texto:", imgErr);
      }
    }

    await navigator.clipboard.writeText(result.template);
    showSuccess("Texto copiado! Cole no WhatsApp 📱");
  } catch (err) {
    showError("Erro ao copiar. Permissão de clipboard necessária.");
  }
}

// --- DAILY CONTENT ---

async function loadDailyContent() {
  const container = document.getElementById("dailyContentContainer");
  container.innerHTML = `<div class="text-center text-gray-400 py-6"><i class="fas fa-spinner fa-spin text-2xl mb-3"></i><p>Gerando conteúdo do dia...</p></div>`;

  try {
    const response = await fetch("/api/daily-content");
    const result = await response.json();

    if (!response.ok) {
      container.innerHTML = `<div class="text-center text-red-400 py-6"><p>${result.error || "Erro ao gerar conteúdo"}</p></div>`;
      return;
    }

    container.innerHTML = `
      <div class="bg-[#0f0f0f] border border-white/10 rounded-lg p-4">
        <div class="flex justify-between items-center mb-3">
          <span class="text-xs text-gray-500">Gerado em ${new Date(result.generated_at).toLocaleString("pt-BR")}</span>
          <button onclick="copyDailyContent()" class="bg-green-500 text-white px-3 py-1 rounded text-xs font-bold hover:bg-green-600 transition">
            <i class="fab fa-whatsapp mr-1"></i>Copiar Tudo
          </button>
        </div>
        <pre id="dailyContentText" class="text-sm text-gray-300 whitespace-pre-wrap font-sans leading-relaxed">${result.content}</pre>
      </div>`;
  } catch (err) {
    container.innerHTML = `<div class="text-center text-red-400 py-6"><p>Erro ao carregar conteúdo</p></div>`;
  }
}

async function copyDailyContent() {
  const text = document.getElementById("dailyContentText");
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text.textContent);
    showSuccess("Conteúdo copiado! Cole nos grupos 📱");
  } catch (err) {
    showError("Erro ao copiar");
  }
}

// --- COMPARE ---

async function handleCompareSearch() {
  const q = document.getElementById("compareSearch").value.trim();
  if (!q) {
    showError("Digite um produto para buscar");
    return;
  }
  compareProduct(q);
}

async function compareProduct(query) {
  const container = document.getElementById("compareContainer");
  container.innerHTML = `<div class="text-center text-gray-400 py-6"><i class="fas fa-spinner fa-spin text-2xl mb-3"></i><p>Buscando "${query}" em todas as plataformas...</p></div>`;

  try {
    const response = await fetch(`/api/compare?q=${encodeURIComponent(query)}`);
    const result = await response.json();

    if (!response.ok) {
      container.innerHTML = `<div class="text-center text-red-400 py-6"><p>${result.error || "Erro na busca"}</p></div>`;
      return;
    }

    if (result.total === 0) {
      container.innerHTML = `
        <div class="text-center text-gray-400 py-6">
          <i class="fas fa-search text-3xl mb-3 opacity-50"></i>
          <p>Nenhum resultado encontrado para "${query}"</p>
        </div>`;
      return;
    }

    const platforms = Object.keys(result.grouped);
    let html = `
      <div class="mb-3 text-sm text-gray-400">
        <span class="bg-[#d4ff3f]/20 text-[#d4ff3f] px-2 py-1 rounded">${result.total} produtos encontrados em ${platforms.length} plataformas</span>
      </div>
      <div class="overflow-x-auto">
        <table class="min-w-full divide-y divide-white/10">
          <thead class="bg-[#0f0f0f]">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Plataforma</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Produto</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Preço</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Ranking</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Ações</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-white/10">`;

    result.data.forEach((item) => {
      const price = parseFloat(item.price_current || item.price || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
      const ranking = item.ranking || item.sales || "-";
      const platform = item.platform || "N/A";
      const url = item.url || item.url_product || "#";
      html += `
        <tr class="hover:bg-[#2a2a2a] transition">
          <td class="px-4 py-3 whitespace-nowrap">
            <span class="platform-badge ${
              platform.toLowerCase().includes("mercado") ? "ml-badge" :
              platform.toLowerCase().includes("shopee") ? "shopee-badge" : "amazon-badge"
            }">${platform}</span>
          </td>
          <td class="px-4 py-3 text-sm text-gray-300 max-w-xs truncate" title="${item.name}">${item.name}</td>
          <td class="px-4 py-3 whitespace-nowrap text-sm font-bold text-[#d4ff3f]">R$ ${price}</td>
          <td class="px-4 py-3 whitespace-nowrap text-sm text-gray-400">${ranking}</td>
          <td class="px-4 py-3 whitespace-nowrap">
            <div class="flex items-center gap-1">
              <a href="${url}" target="_blank" class="text-[#d4ff3f] hover:text-white transition p-1" title="Abrir"><i class="fas fa-external-link-alt"></i></a>
              <button onclick="copyWhatsAppTemplate('${item.id}')" class="text-green-400 hover:text-green-300 transition p-1" title="Copiar WhatsApp"><i class="fab fa-whatsapp"></i></button>
            </div>
          </td>
        </tr>`;
    });

    html += `</tbody></table></div>`;
    container.innerHTML = html;
  } catch (err) {
    container.innerHTML = `<div class="text-center text-red-400 py-6"><p>Erro ao comparar produtos</p></div>`;
  }
}

// Success feedback
function showSuccess(message) {
  const div = document.createElement("div");
  div.className = "fixed top-4 right-4 bg-green-500 text-white px-6 py-3 rounded-lg shadow-lg z-50";
  div.innerHTML = `<i class="fas fa-check-circle mr-2"></i>${message}`;
  document.body.appendChild(div);
  setTimeout(() => div.remove(), 3000);
}
