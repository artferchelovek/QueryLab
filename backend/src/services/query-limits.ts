function integerSetting(name:string, fallback:number, minimum:number, maximum:number) {
  const value=process.env[name] ?? String(fallback);
  const number=Number(value);
  if(!/^\d+$/.test(value) || number<minimum || number>maximum)
    throw new Error(name+' должен быть целым числом от '+minimum+' до '+maximum);
  return number;
}

export const queryLimits={
  concurrency:integerSetting('QUERYLAB_QUERY_CONCURRENCY',2,1,6),
};
