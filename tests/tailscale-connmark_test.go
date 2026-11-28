//go:build linux

package linuxfw

import (
	"encoding/binary"
	"math/rand"
	"os"
	"testing"

	"github.com/google/nftables"
	"github.com/google/nftables/expr"
)

// Execute the actual generated expressions, not a second implementation of
// the patch. Kernel tests below additionally check netlink and hook semantics.
func reEval(t *testing.T, expressions []expr.Any, packet, connmark *uint32, state uint32) bool {
	t.Helper()
	var register uint32
	for _, any := range expressions {
		switch e := any.(type) {
		case *expr.Ct:
			if e.Key == expr.CtKeySTATE { register = state
			} else if e.SourceRegister { *connmark = register
			} else { register = *connmark }
		case *expr.Meta:
			if e.SourceRegister { *packet = register } else { register = *packet }
		case *expr.Bitwise:
			register = (register & binary.NativeEndian.Uint32(e.Mask)) ^ binary.NativeEndian.Uint32(e.Xor)
		case *expr.Cmp:
			equal := register == binary.NativeEndian.Uint32(e.Data)
			if (e.Op == expr.CmpOpEq && !equal) || (e.Op == expr.CmpOpNeq && equal) { return false }
		case *expr.Verdict:
			if e.Kind != expr.VerdictJump { t.Fatalf("unexpected verdict %v", e) }
		default: t.Fatalf("unsupported generated expression %T", any)
		}
	}
	return true
}

func TestREConnmarkMerge(t *testing.T) {
	rng := rand.New(rand.NewSource(144))
	marks := []uint32{0, 0x50535732, 0x00530000, 0x40000, 0x80000, 0xc0000, 0xffffffff, 0xa5001234}
	for i:=0; i<256; i++ { marks=append(marks,uint32(i)<<16|0xaa0055aa) }
	for i:=0; i<10000; i++ { marks=append(marks,rng.Uint32()) }
	for _, restore := range []bool{false,true} {
		for _, source := range marks {
			target:=rng.Uint32()
			packet, ct := source, target
			if restore { packet,ct=target,source }
			for _, rule:=range connmarkMergeRules(nil,nil,restore) { reEval(t,rule.Exprs,&packet,&ct,0) }
			got:=ct; unchanged:=packet
			if restore { got=packet; unchanged=ct }
			want:=(target&^uint32(0x00ff0000))|(source&0x00ff0000)
			if got!=want || unchanged!=source { t.Fatalf("restore=%v source=%x target=%x got=%x want=%x",restore,source,target,got,want) }
		}
	}
	packet,ct:=uint32(0x50535732),uint32(0x50535732)
	if !reEval(t,makeConnmarkRestoreExprs(),&packet,&ct,expr.CtStateBitESTABLISHED) { t.Fatal("established gate rejected proxy mark") }
	if reEval(t,makeConnmarkRestoreExprs(),&packet,&ct,expr.CtStateBitNEW) { t.Fatal("restore applied to NEW") }
	if !reEval(t,makeConnmarkSaveExprs(),&packet,&ct,expr.CtStateBitNEW) { t.Fatal("new gate rejected mark") }
	ct=0
	if reEval(t,makeConnmarkRestoreExprs(),&packet,&ct,expr.CtStateBitESTABLISHED) { t.Fatal("zero source must not erase mark") }
}

// Run only inside a disposable Linux network namespace. The install mode
// leaves the production-generated rules in that namespace for TLS/UDP tests.
func TestREConnmarkKernel(t *testing.T) {
	if os.Getenv("PW2_KERNEL_TEST")!="1" { t.Skip("requires isolated root network namespace") }
	conn:=&nftables.Conn{}
	runner:=newNfTablesRunnerWithConn(t.Logf,conn)
	if !runner.v6Available { t.Fatal("test requires IPv6") }
	for i:=0;i<2;i++ { if err:=runner.AddConnmarkSaveRule(); err!=nil { t.Fatal(err) } }
	check:=func() {
		for _, family:=range []nftables.TableFamily{nftables.TableFamilyIPv4,nftables.TableFamilyIPv6} {
			table:=&nftables.Table{Family:family,Name:"mangle"}
			for _, name:=range []string{connmarkRestoreBits,connmarkSaveBits} {
				chain,err:=getChainFromTable(conn,table,name); if err!=nil { t.Fatal(err) }
				rules,err:=conn.GetRules(table,chain); if err!=nil || len(rules)!=9 { t.Fatalf("%v %s: %d rules, %v",family,name,len(rules),err) }
			}
			for _, hook:=range []string{"PREROUTING","OUTPUT"} {
				chain,err:=getChainFromTable(conn,table,hook); if err!=nil { t.Fatal(err) }
				rules,err:=conn.GetRules(table,chain); if err!=nil || len(rules)!=1 {t.Fatalf("duplicate/missing hook %s: %d %v",hook,len(rules),err)}
			}
		}
	}
	check()
	// Reproduce a family-specific reload, then verify repair of both families.
	conn.DelTable(&nftables.Table{Family:nftables.TableFamilyIPv6,Name:"mangle"})
	if err:=conn.Flush();err!=nil { t.Fatal(err) }
	if err:=runner.AddConnmarkSaveRule();err!=nil { t.Fatal(err) }
	check()
	for i:=0;i<2;i++ { if err:=runner.DelConnmarkSaveRule();err!=nil {t.Fatal(err)} }
	for _, table:=range runner.getTables() {
		mt:=&nftables.Table{Family:table.Proto,Name:"mangle"}
		if _,err:=getChainFromTable(conn,mt,connmarkRestoreBits);err==nil {t.Fatal("restore chain leaked after stop")}
	}
	if os.Getenv("PW2_KERNEL_INSTALL")=="1" {
		if err:=runner.AddConnmarkSaveRule();err!=nil {t.Fatal(err)}
	}
}
