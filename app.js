// Application State
let appState = {
  editors: {},
  csvData: null,
  generatedHTML: ''
};

// Initialize Rich Text Editors
function initializeEditors() {
  const editorConfigs = [
    { id: 'introEditor', key: 'intro' },
    { id: 'welcomeEditor', key: 'welcome' },
    { id: 'tipEditor', key: 'tip' },
    { id: 'trendingEditor', key: 'trending' }
  ];

  editorConfigs.forEach(config => {
    const editor = new Quill(`#${config.id}`, {
      theme: 'snow',
      modules: {
        toolbar: [
          ['bold', 'italic', 'underline'],
          ['link'],
          [{ 'list': 'ordered'}, { 'list': 'bullet' }],
          ['clean']
        ]
      },
      placeholder: 'Enter content here...'
    });
    appState.editors[config.key] = editor;
  });

  // Set default content
  appState.editors.intro.root.innerHTML = '<p>Hi there, hope you had a great weekend!</p>';
  appState.editors.welcome.root.innerHTML = '<p>If this is your first time seeing one of these emails...</p>';
  appState.editors.tip.root.innerHTML = '<p>Add your tips content here with links and formatting</p>';
  appState.editors.trending.root.innerHTML = '<p>Add your trending products list here</p>';
}

// Parse date in M/D/YY format
function parseDate(dateStr) {
  if (!dateStr || !dateStr.trim()) return null;
  
  const parts = dateStr.trim().split('/');
  if (parts.length !== 3) return null;
  
  const month = parseInt(parts[0]) - 1;
  const day = parseInt(parts[1]);
  let year = parseInt(parts[2]);
  
  // Convert 2-digit year to 4-digit
  if (year < 100) {
    year += 2000;
  }
  
  return new Date(year, month, day);
}

// Process raw Google Sheets CSV data
function processDashboardCSV(rawData) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  let totalCampaigns = 0;
  let filteredLowBudget = 0;
  let filteredExpired = 0;
  let filteredMissingImage = 0;
  let includedCampaigns = 0;
  
  const processed = rawData
    .map(row => {
      totalCampaigns++;
      
      // Parse budget (remove $ and commas)
      const budgetStr = row['Remaining Budget'] || '$0';
      const budget = parseFloat(budgetStr.replace(/[$,]/g, ''));
      
      // Parse end date (M/D/YY format)
      const endDateStr = row['End Date'];
      const endDate = endDateStr ? parseDate(endDateStr) : null;
      
      // Get promotional image from CSV
      const promotionalImage = (row['Promotional Image'] || '').trim();
      
      // *** V8 FILTER: Skip if no promotional image ***
      if (!promotionalImage || promotionalImage === '') {
        filteredMissingImage++;
        return null;
      }
      
      // Check if campaign should be included
      if (budget < 300) {
        filteredLowBudget++;
        return null;
      }
      
      if (endDate && endDate < today) {
        filteredExpired++;
        return null;
      }
      
      // Use the promotional image directly (no placeholders)
      const brandName = row['Client'] || 'Brand';
      
      // Convert featured status
      const featuredValue = (row['Newsletter Featured'] || '').trim().toLowerCase();
      const isFeatured = featuredValue === 'yes' ? 'yes' : 'no';
      
      includedCampaigns++;
      
      return {
        brand_name: row['Client'] || '',
        campaign_name: row['Campaign Title'] || '',
        description: row['Newsletter Description'] || '',
        commission_rate: row['Commission Rate'] || '',
        end_date: endDateStr || '',
        campaign_url: row['Campaign Link'] || '',
        store_url: row['Storefront Link'] || '',
        image_url: promotionalImage,
        is_featured: isFeatured,
        featured_order: row['Featured Order'] || '999',
        grid_subtitle: row['Grid Subtitle'] || '',
        budget_remaining: budget,
        sales_per_day: parseFloat(row['Sales Per Day'] || '0')
      };
    })
    .filter(row => row !== null);
  
  return {
    campaigns: processed,
    stats: {
      total: totalCampaigns,
      filteredLowBudget,
      filteredExpired,
      filteredMissingImage,
      included: includedCampaigns
    }
  };
}

// CSV File Upload Handler
function handleFileUpload() {
  const fileInput = document.getElementById('csvFile');
  const fileInfo = document.getElementById('fileInfo');
  const processingStatus = document.getElementById('processingStatus');
  const campaignPreview = document.getElementById('campaignPreview');

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    fileInfo.classList.remove('hidden');
    fileInfo.textContent = `File: ${file.name}`;

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        try {
          // Check if this is a raw Google Sheets export
          const firstRow = results.data[0];
          if (!firstRow) {
            alert('CSV file is empty');
            return;
          }
          
          // Check for Google Sheets column names
          const hasGoogleSheetsColumns = 'Client' in firstRow || 'Campaign Title' in firstRow;
          
          if (hasGoogleSheetsColumns) {
            // Process raw Google Sheets CSV
            const result = processDashboardCSV(results.data);
            appState.csvData = result.campaigns;
            displayProcessingStatus(result.stats);
            displayCampaignPreview(result.campaigns);
          } else {
            // Already processed CSV (fallback)
            appState.csvData = results.data;
            displayCampaignPreview(results.data);
          }
        } catch (error) {
          alert('Error processing CSV file: ' + error.message);
          console.error(error);
        }
      },
      error: (error) => {
        alert('Error parsing CSV file: ' + error.message);
      }
    });
  });
}

// Display processing status
function displayProcessingStatus(stats) {
  const statusDiv = document.getElementById('processingStatus');
  statusDiv.classList.remove('hidden');
  
  const totalFiltered = stats.filteredMissingImage + stats.filteredLowBudget + stats.filteredExpired;
  
  statusDiv.innerHTML = `
    <strong>📊 Processing Complete (V10):</strong>
    <ul>
      <li>Total campaigns in file: ${stats.total}</li>
      <li>Filtered out (missing image): ${stats.filteredMissingImage}</li>
      <li>Filtered out (low budget): ${stats.filteredLowBudget}</li>
      <li>Filtered out (expired): ${stats.filteredExpired}</li>
      <li><strong>Including in newsletter: ${stats.included}</strong></li>
    </ul>
  `;
}

// Display Campaign Preview
function displayCampaignPreview(data) {
  const preview = document.getElementById('campaignPreview');
  preview.classList.remove('hidden');

  const count = data.length;
  const firstFive = data.slice(0, 5).map(c => c.campaign_name || c.brand_name).filter(Boolean);

  preview.innerHTML = `
    <h4>Campaigns Loaded: ${count}</h4>
    <ul>
      ${firstFive.map(name => `<li>${name}</li>`).join('')}
      ${count > 5 ? `<li><em>...and ${count - 5} more</em></li>` : ''}
    </ul>
  `;
}

// Validate Form Data
function validateFormData() {
  const logoUrl = document.getElementById('logoUrl').value.trim();
  const dashboardUrl = document.getElementById('dashboardUrl').value.trim();

  if (!logoUrl) {
    alert('Please enter a Logo URL');
    return false;
  }

  if (!dashboardUrl) {
    alert('Please enter a Dashboard URL');
    return false;
  }

  if (!appState.csvData || appState.csvData.length === 0) {
    alert('Please upload a Campaign CSV file');
    return false;
  }

  return true;
}

// Group and sort campaigns by top campaign performance (V10)
function groupAndSortCampaignsByTopPerformance(campaigns) {
  // Step 1: Group campaigns by brand
  const grouped = {};
  campaigns.forEach(campaign => {
    const brand = campaign.brand_name || 'Unknown';
    if (!grouped[brand]) {
      grouped[brand] = [];
    }
    grouped[brand].push(campaign);
  });
  
  // Step 2: For each brand, find their top campaign by sales_per_day
  const brandPerformance = [];
  Object.keys(grouped).forEach(brand => {
    const brandCampaigns = grouped[brand];
    // Find max sales_per_day for this brand
    const maxSales = Math.max(...brandCampaigns.map(c => c.sales_per_day || 0));
    brandPerformance.push({
      brand: brand,
      campaigns: brandCampaigns,
      topSales: maxSales
    });
  });
  
  // Step 3: Sort brands by their top campaign's sales (highest first)
  brandPerformance.sort((a, b) => b.topSales - a.topSales);
  
  // Step 4: Flatten back to array, keeping brands together in performance order
  const sortedCampaigns = [];
  brandPerformance.forEach(brandData => {
    sortedCampaigns.push(...brandData.campaigns);
  });
  
  return sortedCampaigns;
}

// Process Campaign Data
function processCampaigns(campaigns) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Filter campaigns
  const validCampaigns = campaigns.filter(campaign => {
    const budgetRemaining = parseFloat(campaign.budget_remaining) || 0;
    
    // Check end date
    let isNotExpired = true;
    if (campaign.end_date && campaign.end_date.trim()) {
      const endDate = new Date(campaign.end_date);
      isNotExpired = endDate >= today;
    }

    return budgetRemaining >= 300 && isNotExpired;
  });

  // V10: Group campaigns by brand and sort by top performance
  const groupedCampaigns = groupAndSortCampaignsByTopPerformance(validCampaigns);

  // Separate featured and non-featured (from grouped campaigns)
  const featured = groupedCampaigns
    .filter(c => c.is_featured && c.is_featured.toLowerCase() === 'yes')
    .sort((a, b) => {
      const orderA = parseInt(a.featured_order) || 999;
      const orderB = parseInt(b.featured_order) || 999;
      return orderA - orderB;
    });

  // V10: Grid campaigns are grouped by brand and sorted by performance
  const gridCampaigns = groupedCampaigns
    .filter(c => !c.is_featured || c.is_featured.toLowerCase() !== 'yes');

  return { featured, grid: gridCampaigns };
}

// Generate Newsletter HTML using EXACT original template
function generateNewsletterHTML() {
  const logoUrl = document.getElementById('logoUrl').value.trim();
  const dashboardUrl = document.getElementById('dashboardUrl').value.trim();
  const tipTitle = document.getElementById('tipTitle').value.trim() || 'Featured Press Clippings';
  const trendingTitle = document.getElementById('trendingTitle').value.trim() || '💰 What\'s Converting This Week';
  const footerText = document.getElementById('footerText').value.trim() || 'Questions about these campaigns? Reply to this email!';

  const introHTML = appState.editors.intro.root.innerHTML;
  const welcomeHTML = appState.editors.welcome.root.innerHTML;
  const tipHTML = appState.editors.tip.root.innerHTML;
  const trendingHTML = appState.editors.trending.root.innerHTML;

  const { featured, grid } = processCampaigns(appState.csvData);

  // Generate Featured Campaigns HTML with EXACT template structure
  const featuredHTML = featured.map(campaign => `
<!-- Featured Campaign: ${campaign.brand_name || ''} -->
<tr>
<td style="padding: 20px 30px;">
<table border="0" cellpadding="0" cellspacing="0" width="100%">
<tr>
<td width="65%" valign="top" style="padding-right: 15px;">
<p style="margin: 0 0 10px; font-family: Arial, sans-serif; font-size: 14px; font-weight: bold; color: #333333; line-height: 1.4;">
<span style="background-color: #86957E; color: #ffffff; padding: 4px 8px; border-radius: 4px; font-size: 12px; font-family: Arial, sans-serif;">${campaign.commission_rate || ''}</span> ${campaign.campaign_name || campaign.brand_name}
</p>
<p style="margin: 0 0 10px; font-family: Arial, sans-serif; font-size: 14px; color: #666666; line-height: 1.5;">
${campaign.description || ''}
</p>
<p style="margin: 0; font-family: Arial, sans-serif; font-size: 12px; color: #888888;">
<strong>Ends:</strong> ${campaign.end_date || ''}<br /><a href="${campaign.campaign_url || '#'}" style="color: #002E1C; text-decoration: none; font-weight: bold;">View Campaign</a>
</p>
</td>
<td width="35%" valign="top">
<a href="${campaign.store_url || '#'}"><img src="${campaign.image_url || ''}" alt="${campaign.brand_name || ''}" width="180" style="max-width: 100%;" /></a>
</td>
</tr>
</table>
</td>
</tr>
  `).join('');

  // Generate Grid Campaigns HTML with EXACT template structure (3 columns with 3% spacing)
  const gridHTML = [];
  for (let i = 0; i < grid.length; i += 3) {
    const row = grid.slice(i, i + 3);
    gridHTML.push('<tr>\n');
    
    for (let j = 0; j < row.length; j++) {
      // Add spacing column between campaigns (3% width)
      if (j > 0) {
        gridHTML.push('<td width="3%"></td>\n');
      }
      
      const campaign = row[j];
      gridHTML.push(`<td width="32%" align="center" valign="top" style="padding: 20px; background-color: #F5F5F0; border-radius: 8px;">
<a href="${campaign.campaign_url || '#'}" style="text-decoration: none;">
<img src="${campaign.image_url || ''}" width="80" alt="${campaign.brand_name || ''}" style="max-width: 80px; margin-bottom: 10px;" /><br />
<strong style="font-family: Arial, sans-serif; font-size: 14px; color: #333333;">${campaign.brand_name || ''}</strong><br />
<span style="background-color: #86957E; color: #ffffff; padding: 4px 8px; border-radius: 4px; font-size: 12px; font-family: Arial, sans-serif; margin: 5px 0; display: inline-block;">${campaign.commission_rate || ''}</span><br /><span style="font-family: Arial, sans-serif; font-size: 12px; color: #666666;">${campaign.grid_subtitle || ''}</span>
</a>
</td>\n`);
    }
    
    // Fill empty cells if row has fewer than 3 items
    for (let j = row.length; j < 3; j++) {
      if (j > 0) {
        gridHTML.push('<td width="3%"></td>\n');
      }
      gridHTML.push('<td width="32%"></td>');
    }
    
    gridHTML.push('</tr>\n');
    
    // Add spacing row between campaign rows (except after the last row)
    // colspan="5" accounts for 3 campaigns + 2 spacing columns (3% each)
    if (i + 3 < grid.length) {
      gridHTML.push('<tr><td colspan="5" style="height: 12px;"></td></tr>\n');
    }
  }
  const gridCampaigns = gridHTML.join('');

  // Complete Newsletter HTML with EXACT original template structure
  const html = `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
<title>*|MC:SUBJECT|*</title>
</head>
<body leftmargin="0" marginwidth="0" topmargin="0" marginheight="0" offset="0" style="margin: 0; padding: 0; background-color: #002E1C;">
<center>
<table border="0" cellpadding="0" cellspacing="0" height="100%" width="100%" id="bodyTable" style="background-color: #002E1C;">
<tr>
<td align="center" valign="top" id="bodyCell" style="padding: 20px;">

<!-- Main Container -->
<table border="0" cellpadding="0" cellspacing="0" width="600" id="emailContainer" style="background-color: #ffffff;">

<!-- Logo -->
<tr>
<td align="center" style="padding: 30px;">
<img src="${logoUrl}" alt="Envision Horizons" width="200" style="max-width: 200px;" />
</td>
</tr>

<!-- Welcome -->
<tr>
<td style="padding: 0 30px 20px; font-family: Arial, sans-serif; font-size: 14px; color: #333333; line-height: 1.5;">
<p style="margin: 0 0 15px; font-family: Arial, sans-serif;">${introHTML}</p>
<p style="margin: 0; font-family: Arial, sans-serif;">${welcomeHTML}</p>
</td>
</tr>

<!-- Divider -->
<tr>
<td style="padding: 0 30px;">
<hr style="border: none; border-top: 2px solid #e8effd; margin: 20px 0;" />
</td>
</tr>

<!-- Featured Section Header -->
<tr>
<td style="padding: 20px 30px 10px; font-family: Arial, sans-serif; font-size: 18px; font-weight: bold; color: #002E1C;">
⭐️ Featured Creator Connections Campaigns This Week
</td>
</tr>

${featuredHTML}

<!-- CTA Button -->
<tr>
<td align="center" style="padding: 20px 30px;">
<table border="0" cellpadding="0" cellspacing="0" style="background-color: #F5F5F0; width: 100%;">
<tr>
<td align="center" style="padding: 20px;">
<p style="margin: 0 0 15px; font-family: Arial, sans-serif; font-size: 14px; color: #333333; font-weight: bold;">
Want complete campaign details and access to all our brands?
</p>
<table border="0" cellpadding="0" cellspacing="0">
<tr>
<td align="center" bgcolor="#002E1C" style="padding: 12px 24px; border-radius: 6px;">
<a href="${dashboardUrl}" style="font-family: Arial, sans-serif; font-size: 14px; color: #ffffff; text-decoration: none; font-weight: bold;">View Campaign Dashboard</a>
</td>
</tr>
</table>
</td>
</tr>
</table>
</td>
</tr>

<!-- Divider -->
<tr>
<td style="padding: 0 30px;">
<hr style="border: none; border-top: 2px solid #e8effd; margin: 20px 0;" />
</td>
</tr>

<!-- All Campaigns Header -->
<tr>
<td style="padding: 20px 30px 10px; font-family: Arial, sans-serif; font-size: 18px; font-weight: bold; color: #002E1C;">
More Creator Connections Campaigns
</td>
</tr>

<!-- Campaigns Grid -->
<tr>
<td style="padding: 10px 30px 20px;">
<table border="0" cellpadding="0" cellspacing="0" width="100%">
${gridCampaigns}
</table>
</td>
</tr>

<!-- Bottom CTA Button -->
<tr>
<td align="center" style="padding: 0 30px 20px;">
<table border="0" cellpadding="0" cellspacing="0">
<tr>
<td align="center" bgcolor="#002E1C" style="padding: 12px 24px; border-radius: 6px;">
<a href="${dashboardUrl}" style="font-family: Arial, sans-serif; font-size: 14px; color: #ffffff; text-decoration: none; font-weight: bold;">View Campaign Dashboard</a>
</td>
</tr>
</table>
</td>
</tr>

<!-- Divider -->
<tr>
<td style="padding: 0 30px;">
<hr style="border: none; border-top: 2px solid #e8effd; margin: 20px 0;" />
</td>
</tr>

<!-- Tips Section -->
<tr>
<td style="padding: 20px 30px;">
<p style="margin: 0 0 15px; font-family: Arial, sans-serif; font-size: 18px; font-weight: bold; color: #002E1C;">
💡 Creator Tips &amp; Insights
</p>
<table border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 15px;">
<tr>
<td style="padding: 20px; background-color: #F5F5F0; border-left: 4px solid #97B6C5;">
<p style="margin: 0 0 10px; font-family: Arial, sans-serif; font-size: 14px; font-weight: bold; color: #333333;">
${tipTitle}
</p>
<div style="margin: 0; font-family: Arial, sans-serif; font-size: 14px; color: #666666; line-height: 1.5;">
${tipHTML}
</div>
</td>
</tr>
</table>
<table border="0" cellpadding="0" cellspacing="0" width="100%">
<tr>
<td style="padding: 20px; background-color: #fff8e1; border-left: 4px solid #86957E;">
<p style="margin: 0 0 10px; font-family: Arial, sans-serif; font-size: 14px; font-weight: bold; color: #333333;">
${trendingTitle}
</p>
<div style="margin: 0; font-family: Arial, sans-serif; font-size: 14px; color: #666666; line-height: 1.5;">
${trendingHTML}
</div>
</td>
</tr>
</table>
</td>
</tr>

<!-- Footer -->
<tr>
<td style="padding: 30px; background-color: #F5F5F0;">
<table border="0" cellpadding="0" cellspacing="0" width="100%">
<tr>
<td align="center">
<table border="0" cellpadding="0" cellspacing="0" style="margin-bottom: 15px;">
<tr>
<td style="padding: 0 5px;"><a href="*|LINKEDIN:PROFILEURL|*"><img src="https://cdn-images.mailchimp.com/icons/social-block-v2/color-linkedin-48.png" width="24" height="24" alt="LinkedIn" /></a></td>
<td style="padding: 0 5px;"><a href="*|TWITTER:PROFILEURL|*"><img src="https://cdn-images.mailchimp.com/icons/social-block-v2/color-twitter-48.png" width="24" height="24" alt="Twitter" /></a></td>
<td style="padding: 0 5px;"><a href="*|FACEBOOK:PROFILEURL|*"><img src="https://cdn-images.mailchimp.com/icons/social-block-v2/color-facebook-48.png" width="24" height="24" alt="Facebook" /></a></td>
</tr>
</table>
<p style="margin: 0 0 10px; font-family: Arial, sans-serif; font-size: 12px; color: #666666;">
${footerText}
</p>
<p style="margin: 0 0 5px; font-family: Arial, sans-serif; font-size: 12px; color: #888888;">
<strong>Envision Horizons</strong>
</p>
<p style="margin: 0 0 15px; font-family: Arial, sans-serif; font-size: 12px; color: #888888;">
*|HTML:LIST_ADDRESS_HTML|*
</p>
<p style="margin: 0; font-family: Arial, sans-serif; font-size: 12px; color: #888888;">
<a href="*|UPDATE_PROFILE|*" style="color: #002E1C;">Update preferences</a> | <a href="*|UNSUB|*" style="color: #002E1C;">Unsubscribe</a>
</p>
<p style="margin: 15px 0 0; font-family: Arial, sans-serif; font-size: 12px; color: #888888;">
*|IF:REWARDS|* *|HTML:REWARDS|* *|END:IF|*
</p>
</td>
</tr>
</table>
</td>
</tr>

</table>
<!-- End Main Container -->

</td>
</tr>
</table>
</center>
</body>
</html>`;

  return html;
}

// Generate Button Handler
function handleGenerate() {
  const generateBtn = document.getElementById('generateBtn');
  const loadingIndicator = document.getElementById('loadingIndicator');
  const outputSection = document.getElementById('outputSection');

  generateBtn.addEventListener('click', () => {
    if (!validateFormData()) return;

    // Show loading
    generateBtn.disabled = true;
    loadingIndicator.classList.remove('hidden');

    // Simulate processing delay
    setTimeout(() => {
      try {
        appState.generatedHTML = generateNewsletterHTML();
        
        // Show output section
        outputSection.classList.remove('hidden');
        
        // Load preview
        const previewFrame = document.getElementById('previewFrame');
        const blob = new Blob([appState.generatedHTML], { type: 'text/html' });
        const url = URL.createObjectURL(blob);
        previewFrame.src = url;
        
        // Scroll to output
        outputSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (error) {
        alert('Error generating newsletter: ' + error.message);
      } finally {
        generateBtn.disabled = false;
        loadingIndicator.classList.add('hidden');
      }
    }, 500);
  });
}

// Download Button Handler
function handleDownload() {
  const downloadBtn = document.getElementById('downloadBtn');
  
  downloadBtn.addEventListener('click', () => {
    const blob = new Blob([appState.generatedHTML], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `newsletter_${new Date().toISOString().split('T')[0]}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });
}

// Copy to Clipboard Handler
function handleCopy() {
  const copyBtn = document.getElementById('copyBtn');
  
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(appState.generatedHTML);
      const originalText = copyBtn.textContent;
      copyBtn.textContent = '✓ Copied!';
      setTimeout(() => {
        copyBtn.textContent = originalText;
      }, 2000);
    } catch (error) {
      alert('Failed to copy to clipboard. Please try again.');
    }
  });
}

// Initialize Application
function init() {
  initializeEditors();
  handleFileUpload();
  handleGenerate();
  handleDownload();
  handleCopy();
}

// Run when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
