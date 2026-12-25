# 附錄 C　速查表

```go
// 切片
s := make([]int, 0, 10)
s = append(s, 1, 2)
s = slices.Delete(s, i, i+1)
t := slices.Clone(s)

// map
v, ok := m[key]
delete(m, key)
for _, k := range slices.Sorted(maps.Keys(m)) {
	fmt.Println(k, m[k])
}

// 錯誤
if errors.Is(err, fs.ErrNotExist) {
	return fmt.Errorf("讀取設定 %q: %w", path, err)
}

// 資源
f, err := os.Open(path)
if err != nil {
	return err
}
defer f.Close()

// 並行
var wg sync.WaitGroup
wg.Go(func() { work() })
wg.Wait()

// 逾時
ctx, cancel := context.WithTimeout(ctx, 3*time.Second)
defer cancel()
select {
case r := <-ch:
	use(r)
case <-ctx.Done():
	return ctx.Err()
}
```

提交前的檢查：

```bash
gofmt -l .              # 列出未格式化的檔案，沒有輸出才是正確
go vet ./...
go test -race ./...
go mod tidy -diff
```

效能調查：

```bash
go test -run '^$' -bench . -count 10 . > new.txt && benchstat old.txt new.txt
go test -run '^$' -bench . -cpuprofile cpu.out -memprofile mem.out .
go tool pprof -http=: cpu.out
go build -gcflags=-m ./... 2>&1 | grep 'escapes to heap'
```
