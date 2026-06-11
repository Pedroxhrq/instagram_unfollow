# Instagram Unfollow Tools

English documentation comes first. Brazilian Portuguese documentation is below.

## English

### Overview

This project contains small utilities to help analyze Instagram export data and a browser-console script to unfollow accounts more carefully.

Files in this folder:

- `instagram_unfollow.js`: browser console script with a small control panel for pause, resume, stop, delays, cooldowns, and saved progress.
- `compare_instagram_lists.js`: compares a followers export and a following export, then writes the generated `TO_UNFOLLOW` list directly into `instagram_unfollow.js`.
- `compare_lost_followers.js`: compares an older followers export and a newer followers export to identify who stopped following you.
- `LICENSE`: GNU GPL v3 license text.

### Important Warning

Automating Instagram actions may violate Instagram's Terms of Service and can lead to rate limits or account restrictions. Use these scripts at your own risk.

### Requirements

- Node.js installed to run the JSON comparison utilities.
- Instagram export files in `.json` format.
- A desktop browser with DevTools for running `instagram_unfollow.js`.

### Expected JSON Input

The comparison scripts were written to handle common Instagram export shapes, including structures like:

- `relationships_followers`
- `relationships_following`
- `string_list_data`
- arrays containing objects with `username`, `user`, `value`, or `handle`

### 1. Generate `TO_UNFOLLOW` Automatically

Use this when you have:

- one JSON file with your followers
- one JSON file with the accounts you follow

Command:

```powershell
node .\compare_instagram_lists.js .\followers.json .\following.json
```

What it does:

- reads both JSON files
- finds accounts you follow that do not follow you back
- updates the `const TO_UNFOLLOW = [...]` block inside `instagram_unfollow.js`

Optional custom target file:

```powershell
node .\compare_instagram_lists.js .\followers.json .\following.json .\instagram_unfollow.js
```

### 2. Find Lost Followers

Use this when you have:

- one older followers JSON export
- one newer followers JSON export

Command:

```powershell
node .\compare_lost_followers.js .\past_followers.json .\recent_followers.json
```

What it does:

- compares the older list against the newer list
- prints who was present before and is missing now

### 3. Run the Unfollow Script

After `TO_UNFOLLOW` has been generated:

1. Open Instagram in your browser and log in.
2. Open DevTools.
3. Open the file `instagram_unfollow.js`.
4. Paste the full script into the browser console.
5. Press Enter.
6. Use the control panel to start, pause, resume, or stop.

### Safety Features in `instagram_unfollow.js`

- random delay between unfollows
- cooldown break every few unfollows
- rate-limit stop on HTTP 429
- retry handling for transient failures
- pause and resume without skipping the remaining countdown
- progress saved in `localStorage`

### Notes

- The generated usernames are normalized to lowercase and stripped of a leading `@`.
- If the compare script cannot find the `TO_UNFOLLOW` block, it stops with an error instead of changing the file blindly.

### License

This project is licensed under the GNU General Public License v3. See `LICENSE` for details.

---

## Português do Brasil

### Visão Geral

Este projeto reúne utilitários para analisar exportações do Instagram e um script para o console do navegador que ajuda a tornar o processo de unfollow mais cuidadoso.

Arquivos desta pasta:

- `instagram_unfollow.js`: script para o console do navegador com um pequeno painel de controle que permite pausar, retomar, parar, aplicar atrasos, fazer pausas de cooldown e salvar o progresso.
- `compare_instagram_lists.js`: compara uma exportação de seguidores com uma exportação das contas que você segue e grava a lista gerada em `TO_UNFOLLOW`, dentro de `instagram_unfollow.js`.
- `compare_lost_followers.js`: compara uma exportação antiga de seguidores com uma mais recente para identificar quem deixou de seguir você.
- `LICENSE`: texto da licença GNU GPL v3.

### Aviso Importante

Automatizar ações no Instagram pode violar os Termos de Serviço da plataforma e resultar em rate limit ou outras restrições na conta. Use estes scripts por sua conta e risco.

### Requisitos

- Node.js instalado para executar as utilidades de comparação JSON.
- Arquivos de exportação do Instagram em formato `.json`.
- Um navegador de desktop com DevTools para executar `instagram_unfollow.js`.

### Formato Esperado dos JSONs

Os scripts de comparação foram escritos para lidar com formatos comuns das exportações do Instagram, incluindo estruturas como:

- `relationships_followers`
- `relationships_following`
- `string_list_data`
- arrays contendo objetos com `username`, `user`, `value` ou `handle`

### 1. Gerar `TO_UNFOLLOW` Automaticamente

Use esta opção quando você tiver:

- um arquivo JSON com os seus seguidores
- um arquivo JSON com as contas que você segue

Comando:

```powershell
node .\compare_instagram_lists.js .\followers.json .\following.json
```

O script:

- lê os dois arquivos JSON
- encontra as contas que você segue e que não seguem você de volta
- atualiza o bloco `const TO_UNFOLLOW = [...]` dentro de `instagram_unfollow.js`

Se preferir, você também pode informar um arquivo de destino personalizado:

```powershell
node .\compare_instagram_lists.js .\followers.json .\following.json .\instagram_unfollow.js
```

### 2. Descobrir Quem Deixou de Seguir

Use esta opção quando você tiver:

- uma exportação antiga de seguidores
- uma exportação recente de seguidores

Comando:

```powershell
node .\compare_lost_followers.js .\past_followers.json .\recent_followers.json
```

O script:

- compara a lista antiga com a lista mais recente
- mostra quem aparecia antes e deixou de aparecer agora

### 3. Executar o Script de Unfollow

Depois de gerar `TO_UNFOLLOW`:

1. Abra o Instagram no navegador e faça login.
2. Abra o DevTools.
3. Abra o arquivo `instagram_unfollow.js`.
4. Cole o script inteiro no console do navegador.
5. Pressione Enter.
6. Use o painel de controle para iniciar, pausar, retomar ou parar o processo.

### Recursos de Segurança em `instagram_unfollow.js`

- atraso aleatório entre unfollows
- pausa de cooldown a cada alguns unfollows
- interrupção automática ao detectar rate limit com HTTP 429
- novas tentativas em caso de falhas temporárias
- pausa e retomada sem pular o restante da contagem
- progresso salvo em `localStorage`

### Observações

- Os usernames gerados são normalizados em minúsculas e têm um `@` inicial removido.
- Se o script de comparação não encontrar o bloco `TO_UNFOLLOW`, ele interrompe a execução com erro em vez de alterar o arquivo de forma cega.

### Licença

Este projeto está licenciado sob a GNU General Public License v3. Consulte `LICENSE` para mais detalhes.
