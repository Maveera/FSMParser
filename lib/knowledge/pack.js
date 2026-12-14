// FortiSIEM Reference Knowledge Pack.
// Source of truth: official Fortinet FortiSIEM documentation for the selected version.
// verified:true  -> confirmed on an official docs.fortinet.com page listed in `sources`.
// verified:false -> believed correct but NOT yet confirmed against official docs; the app
//                   flags anything using it as "Requires manual verification".
// Import your FortiSIEM attribute export (Admin > Device Support > Event Attributes) in
// the Attribute Mapping page to make the catalog authoritative for your system.

export const PACKS = {
  7.4: {
    id: '7.4',
    label: 'FortiSIEM 7.4.x',
    builtAt: '2026-12-14',
    sources: [
      {
        title: 'Working with Parsers',
        url: 'https://docs.fortinet.com/document/fortisiem/7.4.2/user-guide/908229/working-with-parsers',
      },
      {
        title: 'Parser Specification',
        url: 'https://docs.fortinet.com/document/fortisiem/7.4.2/user-guide/564765/parser-specification',
      },
      {
        title: 'Event Format Recognizer Specification',
        url: 'https://docs.fortinet.com/document/fortisiem/7.4.2/user-guide/836070/event-format-recognizer-specification',
      },
      {
        title: 'General Parsing Patterns',
        url: 'https://docs.fortinet.com/document/fortisiem/7.4.2/user-guide/204115/general-parsing-patterns',
      },
      {
        title: 'Parsing Instructions',
        url: 'https://docs.fortinet.com/document/fortisiem/7.4.2/user-guide/229719/parsing-instructions',
      },
      {
        title: 'Built-in Patterns',
        url: 'https://docs.fortinet.com/document/fortisiem/7.4.2/user-guide/379605/built-in-patterns',
      },
      {
        title: 'Built-in Functions',
        url: 'https://docs.fortinet.com/document/fortisiem/7.4.2/user-guide/751254/built-in-functions',
      },
      {
        title: 'Base Event Data Model',
        url: 'https://docs.fortinet.com/document/fortisiem/7.4.2/fortisiem-event-data-model/649866',
      },
    ],
    structure: {
      root: 'eventParser',
      sections: [
        'deviceType',
        'appType',
        'patternDefinitions',
        'eventFormatRecognizer',
        'testEvents',
        'parsingInstructions',
      ],
      guiFields: ['Pattern Definitions', 'Event Format Recognizer', 'Parsing Instructions'],
      notes: [
        'Each parser is an XML file for one device or application type.',
        'Regexes go inside CDATA. Field capture syntax inside a regex: <attrOrVar:patternName>. Local variables start with an underscore.',
        'Parsers are evaluated top to bottom; the first matching Event Format Recognizer wins.',
        'Unmatched logs get event type Unknown_Event_Type.',
      ],
    },
    // Parser XML elements / functions allowed in parsingInstructions
    functions: [
      {
        name: 'collectFieldsByRegex',
        kind: 'collect',
        verified: true,
        syntax:
          '<collectFieldsByRegex src="$_rawmsg"><regex><![CDATA[...<attr:pattern>...]]></regex></collectFieldsByRegex>',
      },
      {
        name: 'collectAndSetAttrByRegex',
        kind: 'collect',
        verified: true,
        syntax: '<collectAndSetAttrByRegex src="$_body"><regex>...</regex></collectAndSetAttrByRegex>',
      },
      {
        name: 'collectFieldsByKeyValuePair',
        kind: 'collect',
        verified: true,
        syntax:
          '<collectFieldsByKeyValuePair kvsep="=" sep=" " src="$_body"><attrKeyMap attr="x" key="k"/></collectFieldsByKeyValuePair>',
      },
      {
        name: 'collectAndSetAttrByKeyValuePair',
        kind: 'collect',
        verified: true,
        syntax:
          '<collectAndSetAttrByKeyValuePair sep=" " src="$_body"><attrKeyMap attr="x" key="k="/></collectAndSetAttrByKeyValuePair>',
      },
      {
        name: 'collectAndSetAttrByKeyValuePairMultiValue',
        kind: 'collect',
        verified: true,
        syntax: 'see Collect and Set Functions',
      },
      {
        name: 'collectAndSetAttrByPos',
        kind: 'collect',
        verified: true,
        syntax:
          '<collectAndSetAttrByPos sep="," src="$_body"><attrPosMap attr="x" pos="1"/></collectAndSetAttrByPos>',
      },
      {
        name: 'collectAndSetAttrByPosWithQuotes',
        kind: 'collect',
        verified: true,
        syntax:
          '<collectAndSetAttrByPosWithQuotes sep="," quo="&quot;" src="$_body"><attrPosMap attr="x" pos="1"/></collectAndSetAttrByPosWithQuotes>',
      },
      {
        name: 'collectAndSetAttrByPosWithNestedSep',
        kind: 'collect',
        verified: true,
        syntax: 'see Collect and Set Functions',
      },
      {
        name: 'collectFieldsByCsvFile',
        kind: 'collect',
        verified: true,
        syntax: 'see Collect and Set Functions',
      },
      {
        name: 'collectAndSetAttrByJSON',
        kind: 'collect',
        verified: false,
        syntax:
          '<collectAndSetAttrByJSON src="$_json"><attrKeyMap attr="x" key="a.b"/></collectAndSetAttrByJSON>',
      },
      {
        name: 'collectAndSetAttrByJsonArray',
        kind: 'collect',
        verified: false,
        syntax: 'see Collect and Set Functions',
      },
      {
        name: 'setEventAttribute',
        kind: 'set',
        verified: true,
        syntax: '<setEventAttribute attr="eventType">Value or $var or function()</setEventAttribute>',
      },
      { name: 'when', kind: 'control', verified: true, syntax: '<when test="exist _var"> ... </when>' },
      {
        name: 'choose',
        kind: 'control',
        verified: true,
        syntax: '<choose><when test="...">...</when><otherwise>...</otherwise></choose>',
      },
      { name: 'otherwise', kind: 'control', verified: false, syntax: 'inside <choose>' },
      { name: 'switch', kind: 'control', verified: true, syntax: '<switch><case>...</case></switch>' },
      { name: 'case', kind: 'control', verified: true, syntax: 'inside <switch>' },
      { name: 'regex', kind: 'element', verified: true, syntax: 'child of collect functions' },
      { name: 'attrKeyMap', kind: 'element', verified: true, syntax: '<attrKeyMap attr="attr" key="key"/>' },
      { name: 'attrPosMap', kind: 'element', verified: false, syntax: '<attrPosMap attr="attr" pos="N"/>' },
    ],
    // Functions usable inside setEventAttribute values
    valueFunctions: [
      { name: 'toDateTime', verified: false, syntax: 'toDateTime($_mon, $_day, $_year, $_time)' },
      { name: 'combineMsgId', verified: false, syntax: 'combineMsgId("Vendor-", $_id)' },
      { name: 'normalizeMAC', verified: true, syntax: 'normalizeMAC($_mac)' },
      { name: 'add', verified: true, syntax: 'add($a, $b)' },
      { name: 'calculateDomainEntropy', verified: true, syntax: 'calculateDomainEntropy($domain)' },
      { name: 'resolveDNSName', verified: false, syntax: 'resolveDNSName($host)' },
      { name: 'convertStrToIntIpProto', verified: false, syntax: 'convertStrToIntIpProto($_proto)' },
    ],
    // Built-in global patterns. js = approximation used only for local simulation.
    patterns: [
      { name: 'gPatSyslogPRI', verified: false, js: '<\\d{1,3}>' },
      { name: 'gPatMon', verified: false, js: '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)' },
      { name: 'gPatMonNum', verified: false, js: '\\d{1,2}' },
      { name: 'gPatDay', verified: false, js: '\\d{1,2}' },
      { name: 'gPatYear', verified: false, js: '\\d{4}' },
      { name: 'gPatTime', verified: false, js: '\\d{1,2}:\\d{1,2}:\\d{1,2}' },
      { name: 'gPatHostName', verified: false, js: '[\\w.\\-]+' },
      { name: 'gPatFqdn', verified: false, js: '[\\w.\\-]+' },
      { name: 'gPatIpV4Dot', verified: false, js: '\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}' },
      { name: 'gPatIpAddr', verified: false, js: '[0-9a-fA-F:.]+' },
      { name: 'gPatInt', verified: false, js: '\\d+' },
      { name: 'gPatWord', verified: false, js: '\\w+' },
      { name: 'gPatStr', verified: false, js: '[^\\s]+' },
      { name: 'gPatMesgBody', verified: false, js: '.*' },
      { name: 'gPatMesgBodyMin', verified: false, js: '.*?' },
    ],
    // Attribute catalog. Base Event Data Model entries are verified from the 7.4.2 page.
    attributes: [
      // set within the parser (Base Event Data Model)
      { name: 'eventType', type: 'string', display: 'Event Type', verified: true, parserSet: true },
      { name: 'eventName', type: 'string', display: 'Event Name', verified: true, parserSet: true },
      { name: 'eventSeverity', type: 'uint16', display: 'Event Severity', verified: true, parserSet: true },
      { name: 'eventAction', type: 'uint16', display: 'Event Action', verified: true, parserSet: true },
      { name: 'deviceTime', type: 'DATE', display: 'Device Time', verified: true, parserSet: true },
      // set automatically (read-only for parsers)
      ...[
        'eventId',
        'phRecvTime',
        'reptDevName',
        'reptDevIpAddr',
        'reptVendor',
        'reptModel',
        'phCustId',
        'customer',
        'collectorId',
        'phCollectorName',
        'parserName',
        'eventParsedOk',
        'phEventCategory',
        'eventSeverityCat',
        'rawEventMsg',
        'rawEventSize',
      ].map((n) => ({
        name: n,
        type: /Ip/.test(n) ? 'IP' : n === 'phRecvTime' ? 'DATE' : 'string',
        display: n,
        verified: true,
        automatic: true,
      })),
      // commonly used attributes — confirm against your FortiSIEM export
      ...[
        ['srcIpAddr', 'IP', 'Source IP'],
        ['destIpAddr', 'IP', 'Destination IP'],
        ['srcIpPort', 'uint16', 'Source Port'],
        ['destIpPort', 'uint16', 'Destination Port'],
        ['ipProto', 'uint16', 'IP Protocol'],
        ['srcName', 'string', 'Source Name'],
        ['destName', 'string', 'Destination Name'],
        ['srcMACAddr', 'string', 'Source MAC'],
        ['destMACAddr', 'string', 'Destination MAC'],
        ['hostName', 'string', 'Host Name'],
        ['hostIpAddr', 'IP', 'Host IP'],
        ['hostMACAddr', 'string', 'Host MAC'],
        ['user', 'string', 'User'],
        ['domain', 'string', 'Domain'],
        ['fileName', 'string', 'File Name'],
        ['filePath', 'string', 'File Path'],
        ['hashCode', 'string', 'Hash'],
        ['virusName', 'string', 'Virus Name'],
        ['threatName', 'string', 'Threat Name'],
        ['procName', 'string', 'Process Name'],
        ['command', 'string', 'Command'],
        ['infoURL', 'string', 'URL'],
        ['uriStem', 'string', 'URI Stem'],
        ['uriQuery', 'string', 'URI Query'],
        ['httpMethod', 'string', 'HTTP Method'],
        ['httpStatusCode', 'uint16', 'HTTP Status'],
        ['httpUserAgent', 'string', 'User Agent'],
        ['httpReferrer', 'string', 'Referrer'],
        ['webCategory', 'string', 'Web Category'],
        ['sentBytes64', 'uint64', 'Sent Bytes'],
        ['recvBytes64', 'uint64', 'Received Bytes'],
        ['sentPkts64', 'uint64', 'Sent Packets'],
        ['recvPkts64', 'uint64', 'Received Packets'],
        ['durationMSec', 'uint64', 'Duration (ms)'],
        ['policyName', 'string', 'Policy Name'],
        ['policyId', 'string', 'Policy ID'],
        ['ruleName', 'string', 'Rule Name'],
        ['srcIntfName', 'string', 'Source Interface'],
        ['destIntfName', 'string', 'Destination Interface'],
        ['srcGeoCountry', 'string', 'Source Country'],
        ['appName', 'string', 'Application'],
        ['appCategory', 'string', 'App Category'],
        ['serviceName', 'string', 'Service'],
        ['msg', 'string', 'Message'],
        ['reason', 'string', 'Reason'],
        ['status', 'string', 'Status'],
        ['severityLabel', 'string', 'Severity Label'],
        ['attackName', 'string', 'Attack Name'],
        ['sigId', 'string', 'Signature ID'],
        ['emailSender', 'string', 'Email Sender'],
        ['emailRecipient', 'string', 'Email Recipient'],
        ['emailSubject', 'string', 'Email Subject'],
        ['dnsQuery', 'string', 'DNS Query'],
        ['dnsResponse', 'string', 'DNS Response'],
        ['natSrcIpAddr', 'IP', 'NAT Source IP'],
        ['natDestIpAddr', 'IP', 'NAT Destination IP'],
        ['natSrcIpPort', 'uint16', 'NAT Source Port'],
        ['natDestIpPort', 'uint16', 'NAT Destination Port'],
        ['sessionId', 'string', 'Session ID'],
        ['vlanId', 'uint16', 'VLAN'],
        ['osType', 'string', 'OS Type'],
        ['dbName', 'string', 'Database Name'],
        ['dbUser', 'string', 'Database User'],
        ['sqlQuery', 'string', 'SQL Query'],
        ['cloudAccount', 'string', 'Cloud Account'],
        ['cloudRegion', 'string', 'Cloud Region'],
        ['containerName', 'string', 'Container'],
        ['podName', 'string', 'Pod'],
      ].map(([name, type, display]) => ({ name, type, display, verified: false })),
    ],
  },
};

export const DEFAULT_PACK = '7.4';

export function getPack(versionId) {
  const key = Object.keys(PACKS).find((k) => String(versionId || '').startsWith(k));
  return { pack: PACKS[key || DEFAULT_PACK], exact: !!key };
}

export const VERSIONS = ['7.4', '7.3', '7.2', '7.1', '6.7'];
