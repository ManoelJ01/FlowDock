# FlowDock

MVP frontend para demonstrar agendamento de caminhões e fila virtual dinâmica no cenário de Suape. HTML, CSS e JavaScript puro; dados e contas fictícios persistem apenas no navegador.

## Executar

```bash
python3 -m http.server 8000
```

Abra `http://localhost:8000`. Testes do motor: `npm test` (Node 20+). O modo offline parcial requer que a página tenha sido aberta uma vez em localhost ou HTTPS.

## Contas de demonstração

| Perfil | E-mail | Senha |
| --- | --- | --- |
| Motorista | motorista@flowdock.demo | FlowDock123! |
| Transportadora | transportadora@flowdock.demo | FlowDock123! |
| Terminal | terminal@flowdock.demo | FlowDock123! |

Acesso rápido disponível na entrada. Cadastro de motorista cria conta local. A transportadora vê somente veículos associados à sua empresa simulada. O terminal pode alterar parâmetros, docas, agendamentos e atendimento. A fila é recalculada no navegador para os três perfis. Dados de demonstração podem ser restaurados no perfil do motorista.

## Limites

Autenticação, documentos, permissões e notificações são demonstrativos. Senhas de demonstração e novos cadastros ficam no LocalStorage e **não são seguros para dados reais**. Arquivos de documentos não são enviados nem armazenados: somente nome, validade e estado demonstrativo. GPS funciona somente enquanto a página da viagem estiver ativa e com permissão; chegada simulada é identificada. Não há sincronização entre navegadores, servidores ou dispositivos. O Service Worker mantém recursos estáticos em cache para leitura parcial offline. Os indicadores vêm de dados locais e não representam desempenho real de Suape.

O motor usa ETA, reserva, tolerância, certificados e disponibilidade das docas. A previsão de chamada é ilustrativa e pode mudar quando os dados mudarem. A referência da PoC para espera média de 6,7 minutos e ociosidade de 30 minutos depende de premissas externas não especificadas na descrição; os testes verificam a ordem e os horários determinísticos informados, sem alegar esses indicadores como resultados medidos.
