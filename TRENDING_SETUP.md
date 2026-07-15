# Setup da Página Trending e Tracking de Cliques

## Visão Geral

Este documento explica como configurar e usar a página pública `/trending` e o sistema de tracking de cliques do TrendHunter.

## Estrutura Criada

### 1. Tabela no Supabase (click_tracking.sql)

Execute o SQL em `src/click_tracking.sql` no seu banco de dados Supabase para criar:
- Tabela `click_tracking` - armazena todos os cliques
- View `vw_click_stats` - estatísticas agregadas de cliques
- Políticas RLS para acesso público

### 2. Endpoints API

#### `/api/trending`
- **Método**: GET
- **Descrição**: Retorna os dados da página trending
- **Fonte**: Lê o arquivo `src/trending_data.json` gerado pelo n8n
- **Resposta**:
```json
{
  "top_frequency": [],
  "price_drops": [],
  "emerging": [],
  "last_updated": "2026-05-30T17:00:00.000Z"
}
```

#### `/go/:id`
- **Método**: GET
- **Descrição**: Registra clique e redireciona para o marketplace
- **Parâmetros**: `id` - ID do produto
- **Fluxo**:
  1. Busca produto no banco (products_trend ou shopee_trend)
  2. Registra clique na tabela click_tracking
  3. Redireciona para URL do produto

#### `/api/click-stats`
- **Método**: GET
- **Descrição**: Retorna estatísticas de cliques
- **Resposta**: Top 50 produtos mais clicados

### 3. Página Pública

#### `/trending.html`
Página pública que exibe:
- 🔥 Top 10 Produtos por Frequência
- 📉 Top 10 Quedas de Preço
- 🚀 Produtos Emergentes

## Formato do JSON (n8n)

O n8n deve gerar um arquivo JSON em `src/trending_data.json` com o seguinte formato:

```json
{
  "top_frequency": [
    {
      "id": "1",
      "name": "Nome do Produto",
      "platform": "Mercado Livre",
      "category": "Categoria",
      "price_current": 99.90,
      "image_url": "https://...",
      "frequency": 15,
      "affiliate_link": "https://mercadolivre.com.br/produto?aff_id=12345"
    }
  ],
  "price_drops": [
    {
      "id": "2",
      "name": "Nome do Produto",
      "platform": "Amazon",
      "category": "Categoria",
      "price_old": 199.90,
      "price_current": 149.90,
      "drop_percentage": 25,
      "image_url": "https://...",
      "affiliate_link": "https://amazon.com.br/produto?tag=seutag-20"
    }
  ],
  "emerging": [
    {
      "id": "3",
      "name": "Nome do Produto",
      "platform": "Shopee",
      "category": "Categoria",
      "price_current": 79.90,
      "image_url": "https://...",
      "growth": 150,
      "affiliate_link": "https://shopee.com.br/produto?aff_id=12345"
    }
  ],
  "last_updated": "2026-05-30T17:00:00.000Z"
}
```

**Campo Obrigatório: `affiliate_link`**
- Link de afiliado do produto para monetização
- Se não fornecido, a página usa `/go/:id` para tracking interno
- Formatos:
  - Mercado Livre: `https://mercadolivre.com.br/produto?aff_id=SEU_ID`
  - Amazon: `https://amazon.com.br/produto?tag=SEU_TAG-20`
  - Shopee: `https://shopee.com.br/produto?aff_id=SEU_ID`

## Workflow do n8n

### 1. Top 10 Produtos por Frequência
- Query: Contar aparições de produtos nos rankings
- Ordenar: Por frequência descendente
- Limitar: 10 produtos
- Campos: id, name, platform, category, price_current, image_url, frequency, affiliate_link

### 2. Top 10 Quedas de Preço
- Query: Calcular porcentagem de queda (price_old - price_current) / price_old * 100
- Ordenar: Por porcentagem de queda descendente
- Limitar: 10 produtos
- Campos: id, name, platform, category, price_old, price_current, drop_percentage, image_url, affiliate_link

### 3. Produtos Emergentes
- Query: Identificar produtos que entraram recentemente nos rankings
- Calcular: Crescimento de ranking ou aparições
- Ordenar: Por crescimento descendente
- Limitar: 10 produtos
- Campos: id, name, platform, category, price_current, image_url, growth, affiliate_link

### 4. Salvar JSON
- Usar nó "Write Binary File" do n8n
- Caminho: `src/trending_data.json`
- Agendamento: Diário (ex: 00:00)

## Como Usar

### 1. Acessar a Página
```
http://localhost:3001/trending.html
```

### 2. Links de Tracking
Na página trending, cada botão "Ver" usa o formato:
```html
<a href="/go/{product_id}" target="_blank">Ver Produto</a>
```

### 3. Analytics de Cliques
Acessar estatísticas:
```
http://localhost:3001/api/click-stats
```

## Próximos Passos

1. **Executar o SQL** no Supabase:
   ```bash
   # Copie e execute o conteúdo de src/click_tracking.sql
   ```

2. **Configurar o n8n**:
   - Criar workflow para gerar o JSON
   - Configurar agendamento diário
   - Testar geração do arquivo

3. **Deploy**:
   - O servidor já está configurado
   - A página estará disponível em produção

## Testes Realizados

✅ Endpoint `/api/trending` funcionando
✅ Página `/trending.html` carregando
✅ JSON de exemplo criado
✅ Servidor rodando na porta 3001

## Notas Importantes

- O tracking de cliques requer que o Supabase esteja conectado
- IDs dos produtos devem existir em `products_trend` ou `shopee_trend`
- O JSON deve ser gerado diariamente pelo n8n
- A página é pública e não requer autenticação
