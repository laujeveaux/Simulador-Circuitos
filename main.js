// Módulos para controlar o ciclo de vida da aplicação e criar janelas
const { app, BrowserWindow } = require('electron');
const path = require('path');

// Função que cria a janela do navegador
const createWindow = () => {
  const mainWindow = new BrowserWindow({
    width: 1200, // Largura da janela
    height: 800,  // Altura da janela
    webPreferences: {
      // O preload não é necessário para o seu projeto, mas deixamos a estrutura aqui
    }
  });

  // Carrega o arquivo index.html no aplicativo
  mainWindow.loadFile('index.html');
};

// Este método será chamado quando o Electron terminar a inicialização
// e estiver pronto para criar janelas do navegador.
app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// Encerra o aplicativo quando todas as janelas forem fechadas.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
